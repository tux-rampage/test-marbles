import { TestScheduler } from 'rxjs/testing';
import { ExpectationResult, MatcherResult } from '../internal-matchers';

/**
 * Exported return type of TestMessage[] to avoid importing internal APIs.
 */
export type TestMessages = ReturnType<typeof TestScheduler.parseMarbles>;

/**
 * Exported return type of SubscriptionLog to avoid importing internal APIs.
 */
export type SubscriptionLog = ReturnType<typeof TestScheduler.parseMarblesAsSubscriptions>;

export interface DeferredFlushableTest {
  resolve(result: MatcherResult): void;
  reject(error: any): void;
  promise: Promise<ExpectationResult>;
}

export interface FlushableTest {
  ready: boolean;
  actual?: any[];
  expected?: any[];
  deferred?: DeferredFlushableTest;
}

export type FlushableTestsProvider = () => FlushableTest[];
