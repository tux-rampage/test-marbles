import { TestScheduler } from 'rxjs/testing';
import { ExpectationResult } from '../internal-matchers';

/**
 * Exported return type of TestMessage[] to avoid importing internal APIs.
 */
export type TestMessages = ReturnType<typeof TestScheduler.parseMarbles>;

/**
 * Exported return type of SubscriptionLog to avoid importing internal APIs.
 */
export type SubscriptionLog = ReturnType<typeof TestScheduler.parseMarblesAsSubscriptions>;

export interface FlushableTest {
  ready: boolean;
  actual?: any[];
  expected?: any[];
  deferred?: {
    resolve(result: ExpectationResult): void;
    reject(error: any): void;
  };
}

export type FlushableTestsProvider = () => FlushableTest[];
