import * as assert from 'assert';
import { MetricsAggregator } from '../metrics/aggregator';
import { UsageBucket, GroupByOption } from '../openai/usageTypes';
import * as sampleResponse from './fixtures/sample-response.json';

suite('Metrics Aggregator Test Suite', () => {
    let aggregator: MetricsAggregator;

    setup(() => {
        aggregator = new MetricsAggregator();
    });

    test('aggregateBuckets should sum all metrics', () => {
        const buckets = sampleResponse.data as UsageBucket[];
        const metrics = aggregator.aggregateBuckets(buckets);

        // Expected: 1250 + 3200 + 890 = 5340 input tokens
        assert.strictEqual(metrics.inputTokens, 5340);
        // Expected: 450 + 1100 + 320 = 1870 output tokens
        assert.strictEqual(metrics.outputTokens, 1870);
        // Expected: 5340 + 1870 = 7210 total tokens
        assert.strictEqual(metrics.totalTokens, 7210);
        // Expected: 5 + 3 + 4 = 12 requests
        assert.strictEqual(metrics.requests, 12);
    });

    test('groupMetrics should group by model', () => {
        const buckets = sampleResponse.data as UsageBucket[];
        const grouped = aggregator.groupMetrics(buckets, GroupByOption.MODEL);

        // Overall totals
        assert.strictEqual(grouped.overall.inputTokens, 5340);
        assert.strictEqual(grouped.overall.outputTokens, 1870);
        assert.strictEqual(grouped.overall.totalTokens, 7210);
        assert.strictEqual(grouped.overall.requests, 12);

        // By group
        assert.ok(grouped.byGroup['gpt-4o-mini']);
        assert.ok(grouped.byGroup['gpt-4o']);

        // gpt-4o-mini: 1250 + 890 = 2140 input
        assert.strictEqual(grouped.byGroup['gpt-4o-mini'].inputTokens, 2140);
        // gpt-4o-mini: 450 + 320 = 770 output
        assert.strictEqual(grouped.byGroup['gpt-4o-mini'].outputTokens, 770);
        // gpt-4o-mini: 5 + 4 = 9 requests
        assert.strictEqual(grouped.byGroup['gpt-4o-mini'].requests, 9);

        // gpt-4o: 3200 input
        assert.strictEqual(grouped.byGroup['gpt-4o'].inputTokens, 3200);
        // gpt-4o: 1100 output
        assert.strictEqual(grouped.byGroup['gpt-4o'].outputTokens, 1100);
        // gpt-4o: 3 requests
        assert.strictEqual(grouped.byGroup['gpt-4o'].requests, 3);
    });

    test('aggregateBuckets should handle empty buckets', () => {
        const metrics = aggregator.aggregateBuckets([]);
        assert.strictEqual(metrics.inputTokens, 0);
        assert.strictEqual(metrics.outputTokens, 0);
        assert.strictEqual(metrics.totalTokens, 0);
        assert.strictEqual(metrics.requests, 0);
    });

    test('aggregateBuckets should handle malformed buckets', () => {
        const malformedBuckets: UsageBucket[] = [
            { results: undefined },
            { results: [] },
            {
                results: [
                    { input_tokens: 100 }, // missing output_tokens and requests
                ],
            },
        ];

        const metrics = aggregator.aggregateBuckets(malformedBuckets);
        assert.strictEqual(metrics.inputTokens, 100);
        assert.strictEqual(metrics.outputTokens, 0);
        assert.strictEqual(metrics.totalTokens, 100);
        assert.strictEqual(metrics.requests, 0);
    });
});
