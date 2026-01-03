import * as vscode from 'vscode';
import { Logger } from '../util/logger';
import {
    UsageApiResponse,
    UsageBucket,
    UsageFetchParams,
    TimeWindow,
    CacheKey,
    CachedUsageData,
    GroupedMetrics,
} from './usageTypes';
import { MetricsAggregator } from '../metrics/aggregator';

/**
 * HTTP client for OpenAI Usage API with pagination and caching
 */
export class UsageClient {
    private logger: Logger;
    private aggregator: MetricsAggregator;
    private cache: Map<string, CachedUsageData>;
    private readonly CACHE_TTL_MS = 30000; // 30 seconds

    constructor() {
        this.logger = Logger.getInstance();
        this.aggregator = new MetricsAggregator();
        this.cache = new Map();
    }

    /**
     * Fetch usage data with caching
     */
    async fetchUsage(
        apiKey: string,
        params: UsageFetchParams
    ): Promise<GroupedMetrics> {
        // Check cache first
        const cacheKey = this.getCacheKey(params);
        const cached = this.cache.get(cacheKey);

        if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
            this.logger.debug(`Using cached data for ${cacheKey}`);
            return cached.metrics;
        }

        // Fetch from API
        this.logger.info(`Fetching usage: startTime=${params.startTime}, bucketWidth=${params.bucketWidth}, groupBy=${params.groupBy}`);

        try {
            const buckets = await this.fetchAllPages(apiKey, params);
            const metrics = params.groupBy
                ? this.aggregator.groupMetrics(buckets, params.groupBy)
                : { overall: this.aggregator.aggregateBuckets(buckets), byGroup: {} };

            // Update cache
            this.cache.set(cacheKey, {
                metrics,
                timestamp: Date.now(),
                lastUpdated: new Date().toLocaleTimeString(),
            });

            return metrics;
        } catch (error) {
            this.logger.error('Failed to fetch usage', error as Error);

            // Return cached data if available, even if expired
            if (cached) {
                this.logger.warn('Returning expired cached data due to error');
                return cached.metrics;
            }

            throw error;
        }
    }

    /**
     * Get last updated timestamp for cached data
     */
    getLastUpdated(params: UsageFetchParams): string | undefined {
        const cacheKey = this.getCacheKey(params);
        return this.cache.get(cacheKey)?.lastUpdated;
    }

    /**
     * Fetch all pages with pagination
     */
    private async fetchAllPages(
        apiKey: string,
        params: UsageFetchParams
    ): Promise<UsageBucket[]> {
        const allBuckets: UsageBucket[] = [];
        let nextPage: string | undefined;
        let pageCount = 0;
        const maxPages = 100; // Safety limit

        do {
            const response = await this.fetchPage(apiKey, params, nextPage);

            // Handle different response formats defensively
            const buckets = response.data ?? response.buckets ?? [];
            allBuckets.push(...buckets);

            nextPage = response.next_page;
            pageCount++;

            if (pageCount >= maxPages) {
                this.logger.warn(`Reached max pages limit (${maxPages})`);
                break;
            }
        } while (nextPage);

        this.logger.debug(`Fetched ${allBuckets.length} buckets across ${pageCount} pages`);
        return allBuckets;
    }

    /**
     * Fetch a single page with retry logic
     */
    private async fetchPage(
        apiKey: string,
        params: UsageFetchParams,
        page?: string
    ): Promise<UsageApiResponse> {
        const config = vscode.workspace.getConfiguration('openaiOrgUsageMeter');
        const baseUrl = config.get<string>('apiBaseUrl', 'https://api.openai.com');
        const orgIdHeader = config.get<string>('orgIdHeader', '');
        const additionalHeaders = config.get<Record<string, string>>('additionalHeaders', {});

        const url = this.buildUrl(baseUrl, params, page);
        const headers = this.buildHeaders(apiKey, orgIdHeader, additionalHeaders);

        let attempt = 0;
        const maxAttempts = 3;

        while (attempt < maxAttempts) {
            try {
                const response = await fetch(url, { method: 'GET', headers });

                if (response.status === 429) {
                    const retryAfter = parseInt(response.headers.get('Retry-After') ?? '5', 10);
                    const backoffMs = Math.min(retryAfter * 1000, 60000);
                    this.logger.warn(`Rate limited (429), backing off for ${backoffMs}ms`);
                    await this.sleep(backoffMs);
                    attempt++;
                    continue;
                }

                if (response.status >= 500) {
                    const backoffMs = Math.min(Math.pow(2, attempt) * 1000, 60000);
                    this.logger.warn(`Server error (${response.status}), backing off for ${backoffMs}ms`);
                    await this.sleep(backoffMs);
                    attempt++;
                    continue;
                }

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(`HTTP ${response.status}: ${errorText}`);
                }

                const data = await response.json() as UsageApiResponse;
                return data;
            } catch (error) {
                if (attempt >= maxAttempts - 1) {
                    throw error;
                }
                const backoffMs = Math.min(Math.pow(2, attempt) * 1000, 60000);
                this.logger.warn(`Request failed, retrying in ${backoffMs}ms`);
                await this.sleep(backoffMs);
                attempt++;
            }
        }

        throw new Error('Max retry attempts reached');
    }

    /**
     * Build API URL with query parameters
     */
    private buildUrl(baseUrl: string, params: UsageFetchParams, page?: string): string {
        const url = new URL('/v1/organization/usage/completions', baseUrl);
        const searchParams = new URLSearchParams();

        searchParams.append('start_time', params.startTime.toString());
        searchParams.append('bucket_width', params.bucketWidth);
        searchParams.append('limit', params.limit.toString());

        if (params.groupBy) {
            searchParams.append('group_by[]', params.groupBy);
        }

        if (params.modelsFilter && params.modelsFilter.length > 0) {
            params.modelsFilter.forEach(model => {
                searchParams.append('models[]', model);
            });
        }

        if (page) {
            searchParams.append('page', page);
        }

        url.search = searchParams.toString();
        return url.toString();
    }

    /**
     * Build request headers
     */
    private buildHeaders(
        apiKey: string,
        orgIdHeader: string,
        additionalHeaders: Record<string, string>
    ): Record<string, string> {
        const headers: Record<string, string> = {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        };

        if (orgIdHeader) {
            headers['OpenAI-Organization'] = orgIdHeader;
        }

        // Add user-configured additional headers
        Object.assign(headers, additionalHeaders);

        return headers;
    }

    /**
     * Generate cache key from parameters
     */
    private getCacheKey(params: UsageFetchParams): string {
        const modelsKey = params.modelsFilter?.sort().join(',') ?? '';
        return `${params.startTime}-${params.bucketWidth}-${params.groupBy ?? 'none'}-${modelsKey}`;
    }

    /**
     * Sleep helper
     */
    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Clear cache
     */
    clearCache(): void {
        this.cache.clear();
        this.logger.debug('Cache cleared');
    }
}
