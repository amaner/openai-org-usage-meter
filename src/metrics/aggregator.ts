import { UsageBucket, AggregatedMetrics, GroupedMetrics, GroupByOption } from '../openai/usageTypes';

/**
 * Aggregates usage buckets into metrics
 */
export class MetricsAggregator {
    /**
     * Sum all buckets into overall totals
     */
    aggregateBuckets(buckets: UsageBucket[]): AggregatedMetrics {
        const metrics: AggregatedMetrics = {
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            requests: 0,
        };

        for (const bucket of buckets) {
            if (!bucket.results || !Array.isArray(bucket.results)) {
                continue;
            }

            for (const result of bucket.results) {
                const inputTokens = result.input_tokens ?? 0;
                const outputTokens = result.output_tokens ?? 0;
                const requests = result.num_model_requests ?? 0;

                metrics.inputTokens += inputTokens;
                metrics.outputTokens += outputTokens;
                metrics.totalTokens += inputTokens + outputTokens;
                metrics.requests += requests;
            }
        }

        return metrics;
    }

    /**
     * Group metrics by specified field
     */
    groupMetrics(buckets: UsageBucket[], groupBy: GroupByOption): GroupedMetrics {
        const byGroup: Record<string, AggregatedMetrics> = {};
        const overall = this.aggregateBuckets(buckets);

        for (const bucket of buckets) {
            if (!bucket.results || !Array.isArray(bucket.results)) {
                continue;
            }

            for (const result of bucket.results) {
                const groupKey = result.aggregated_by?.[groupBy] ?? 'unknown';

                if (!byGroup[groupKey]) {
                    byGroup[groupKey] = {
                        inputTokens: 0,
                        outputTokens: 0,
                        totalTokens: 0,
                        requests: 0,
                    };
                }

                const inputTokens = result.input_tokens ?? 0;
                const outputTokens = result.output_tokens ?? 0;
                const requests = result.num_model_requests ?? 0;

                byGroup[groupKey].inputTokens += inputTokens;
                byGroup[groupKey].outputTokens += outputTokens;
                byGroup[groupKey].totalTokens += inputTokens + outputTokens;
                byGroup[groupKey].requests += requests;
            }
        }

        return { overall, byGroup };
    }
}
