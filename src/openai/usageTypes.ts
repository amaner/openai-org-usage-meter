/**
 * Time window options for usage display
 */
export enum TimeWindow {
    MINUTES_60 = '60m',
    HOURS_24 = '24h',
    DAYS_7 = '7d',
}

/**
 * Grouping options for usage breakdown
 */
export enum GroupByOption {
    MODEL = 'model',
    PROJECT_ID = 'project_id',
    API_KEY_ID = 'api_key_id',
}

/**
 * Bucket width options for the API
 */
export enum BucketWidth {
    MINUTE = '1m',
    HOUR = '1h',
    DAY = '1d',
}

/**
 * Individual usage bucket from the API response
 */
export interface UsageBucket {
    start_time?: number;
    end_time?: number;
    results?: Array<{
        aggregated_by?: Record<string, string>;
        input_tokens?: number;
        output_tokens?: number;
        num_model_requests?: number;
    }>;
}

/**
 * OpenAI Usage API response structure
 */
export interface UsageApiResponse {
    object: string;
    data?: UsageBucket[];
    buckets?: UsageBucket[];
    next_page?: string;
    has_more?: boolean;
}

/**
 * Aggregated metrics for display
 */
export interface AggregatedMetrics {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    requests: number;
}

/**
 * Grouped metrics with per-group breakdown
 */
export interface GroupedMetrics {
    overall: AggregatedMetrics;
    byGroup: Record<string, AggregatedMetrics>;
}

/**
 * Parameters for fetching usage data
 */
export interface UsageFetchParams {
    startTime: number;
    bucketWidth: BucketWidth;
    limit: number;
    groupBy?: GroupByOption;
    modelsFilter?: string[];
}

/**
 * Cache key for usage data
 */
export interface CacheKey {
    window: TimeWindow;
    groupBy: GroupByOption;
    modelsFilter: string[];
}

/**
 * Cached usage data
 */
export interface CachedUsageData {
    metrics: GroupedMetrics;
    timestamp: number;
    lastUpdated: string;
}
