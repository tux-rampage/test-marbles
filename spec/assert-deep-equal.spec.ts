import { of } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import type { MatcherResult } from '../src/internal-matchers';
import { assertDeepEqual, evaluateDeepEqual, MessageOrSubscription } from '../src/rxjs/assert-deep-equal';
import { FlushableTest, SubscriptionLog, TestMessages } from '../src/rxjs/types';

const matchers = vi.hoisted(() => ({
  toBeSubscriptions: vi.fn(),
  toBeNotifications: vi.fn(),
  toHaveEmptySubscriptions: vi.fn(),
}));

vi.mock('../src/internal-matchers', () => ({
  match: vi.fn(() => matchers),
}));

const subscriptions: SubscriptionLog[] = [
  { subscribedFrame: 30, unsubscribedFrame: 60 },
  { subscribedFrame: 10, unsubscribedFrame: 50 },
];

const notifications: TestMessages = [
  { frame: 30, notification: { kind: 'N', value: 'b' } },
  { frame: 110, notification: { kind: 'N', value: 'e' } },
];

const passResult: MatcherResult = { pass: true, type: 'toBeNotifications' };

/**
 * Mimics rxjs TestScheduler.flush(): ready tests are asserted while iterating
 * the (not yet reassigned) flushTests array and removed afterwards.
 */
function flush(tests: FlushableTest[], assert: (actual: any, expected: any) => void): FlushableTest[] {
  return tests.filter((test) => {
    if (test.ready) {
      assert(test.actual, test.expected);
      return false;
    }
    return true;
  });
}

function createDeferred() {
  return { resolve: vi.fn(), reject: vi.fn(), promise: Promise.resolve({ pass: true, message: () => '' }) };
}

describe('assert-deep-equal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    matchers.toBeNotifications.mockReturnValue(passResult);
    matchers.toBeSubscriptions.mockReturnValue({ ...passResult, type: 'toBeSubscriptions' });
    matchers.toHaveEmptySubscriptions.mockReturnValue({ ...passResult, type: 'toHaveEmptySubscriptions' });
  });

  describe('evaluateDeepEqual', () => {
    it.each<[string, MessageOrSubscription, MessageOrSubscription, keyof typeof matchers]>([
      ['both are subscription logs', subscriptions, subscriptions, 'toBeSubscriptions'],
      ['actual is empty and expected are subscription logs', [], subscriptions, 'toBeSubscriptions'],
      ['both are empty', [], [], 'toBeSubscriptions'],
      ['actual are subscription logs and expected is empty', subscriptions, [], 'toHaveEmptySubscriptions'],
      ['both are notifications', notifications, notifications, 'toBeNotifications'],
      ['actual is empty and expected are notifications', [], notifications, 'toBeNotifications'],
      ['actual are notifications and expected is empty', notifications, [], 'toBeNotifications'],
    ])('should use %s → %s', (_, actual, expected, matcher) => {
      evaluateDeepEqual(actual, expected);

      for (const [name, fn] of Object.entries(matchers)) {
        expect(fn).toHaveBeenCalledTimes(name === matcher ? 1 : 0);
      }
    });

    it('should return the matcher result', () => {
      const result: MatcherResult = { pass: false, type: 'toBeNotifications', actual: 'a', expected: 'b' };
      matchers.toBeNotifications.mockReturnValueOnce(result);

      expect(evaluateDeepEqual(notifications, notifications)).toBe(result);
    });
  });

  describe('assertDeepEqual', () => {
    it('should create an assertion function without querying the pending tests', () => {
      const provider = vi.fn((): FlushableTest[] => []);

      expect(assertDeepEqual(provider)).toBeTypeOf('function');
      expect(provider).not.toHaveBeenCalled();
    });

    it('should ignore calls without expected value', () => {
      const provider = vi.fn((): FlushableTest[] => []);

      assertDeepEqual(provider)(notifications, undefined as any);

      expect(provider).not.toHaveBeenCalled();
      expect(matchers.toBeNotifications).not.toHaveBeenCalled();
    });

    it('should evaluate without throwing when there is no matching pending test and the matcher passes', () => {
      const assert = assertDeepEqual(() => []);

      expect(() => assert(notifications, notifications)).not.toThrow();
      expect(matchers.toBeNotifications).toHaveBeenCalledTimes(1);
    });

    it('should evaluate without throwing when the pending test is not deferred and the matcher passes', () => {
      const tests: FlushableTest[] = [{ ready: true, actual: notifications, expected: notifications }];
      const assert = assertDeepEqual(() => tests);

      expect(() => flush(tests, assert)).not.toThrow();
      expect(matchers.toBeNotifications).toHaveBeenCalledTimes(1);
    });

    it.each<[string, MatcherResult, string]>([
      [
        'toBeNotifications',
        { pass: false, type: 'toBeNotifications', actual: '-a|', expected: '-b|' },
        'Expected: "-b|"\nReceived: "-a|"',
      ],
      [
        'toBeSubscriptions',
        { pass: false, type: 'toBeSubscriptions', actual: ['^!'], expected: ['-^!'] },
        'Expected: ["-^!"]\nReceived: ["^!"]',
      ],
      [
        'toHaveEmptySubscriptions',
        { pass: false, type: 'toHaveEmptySubscriptions', actual: ['^!'] },
        'Expected observable to have no subscriptions\nReceived: ["^!"]',
      ],
      [
        'isSubscriptionLogArray',
        { pass: false, type: 'isSubscriptionLogArray', actual: [{ frame: 1 }] },
        'Expected a subscription log array, but received: [{"frame":1}]',
      ],
    ])('should throw when a non-deferred %s assertion fails', (_, result, message) => {
      matchers.toBeNotifications.mockReturnValueOnce(result);
      const assert = assertDeepEqual(() => []);

      expect(() => assert(notifications, notifications)).toThrow(new Error(message));
    });

    it('should throw when a pending test without deferred fails', () => {
      matchers.toBeNotifications.mockReturnValueOnce({ pass: false, type: 'toBeNotifications' });
      const tests: FlushableTest[] = [{ ready: true, actual: notifications, expected: notifications }];
      const assert = assertDeepEqual(() => tests);

      expect(() => flush(tests, assert)).toThrow();
    });

    it('should resolve a failing deferred test instead of throwing', () => {
      const result: MatcherResult = { pass: false, type: 'toBeNotifications', actual: 'a', expected: 'b' };
      const deferred = createDeferred();
      const tests: FlushableTest[] = [{ ready: true, actual: notifications, expected: notifications, deferred }];
      const assert = assertDeepEqual(() => tests);
      matchers.toBeNotifications.mockReturnValueOnce(result);

      expect(() => flush(tests, assert)).not.toThrow();
      expect(deferred.resolve).toHaveBeenCalledExactlyOnceWith(result);
      expect(deferred.reject).not.toHaveBeenCalled();
    });

    it('should reject the deferred test when the matcher throws', () => {
      const error = new Error('matcher failed');
      const deferred = createDeferred();
      const tests: FlushableTest[] = [{ ready: true, actual: notifications, expected: notifications, deferred }];
      const assert = assertDeepEqual(() => tests);
      matchers.toBeNotifications.mockImplementationOnce(() => {
        throw error;
      });

      flush(tests, assert);

      expect(deferred.reject).toHaveBeenCalledExactlyOnceWith(error);
      expect(deferred.resolve).not.toHaveBeenCalled();
    });

    it('should resolve each ready test with its own result, skipping tests that are not ready', () => {
      const results: MatcherResult[] = [
        { pass: true, type: 'toBeNotifications', actual: 'first' },
        { pass: false, type: 'toBeSubscriptions', actual: 'second' },
      ];
      const notReady = createDeferred();
      const first = createDeferred();
      const second = createDeferred();
      const tests: FlushableTest[] = [
        { ready: false, actual: notifications, expected: notifications, deferred: notReady },
        { ready: true, actual: notifications, expected: notifications, deferred: first },
        { ready: true, actual: subscriptions, expected: subscriptions, deferred: second },
      ];
      const assert = assertDeepEqual(() => tests);
      matchers.toBeNotifications.mockReturnValueOnce(results[0]);
      matchers.toBeSubscriptions.mockReturnValueOnce(results[1]);

      const remaining = flush(tests, assert);

      expect(first.resolve).toHaveBeenCalledExactlyOnceWith(results[0]);
      expect(second.resolve).toHaveBeenCalledExactlyOnceWith(results[1]);
      expect(notReady.resolve).not.toHaveBeenCalled();
      expect(remaining).toEqual([tests[0]]);
    });

    it('should match tests by identity, not by deep equality', () => {
      const first = createDeferred();
      const second = createDeferred();
      const tests: FlushableTest[] = [
        { ready: true, actual: [...notifications], expected: [...notifications], deferred: first },
        { ready: true, actual: [...notifications], expected: [...notifications], deferred: second },
      ];
      const assert = assertDeepEqual(() => tests);

      assert(tests[1].actual as TestMessages, tests[1].expected as TestMessages);

      expect(second.resolve).toHaveBeenCalledTimes(1);
      expect(first.resolve).not.toHaveBeenCalled();
    });

    it('should resolve deferred tests across multiple flushes', () => {
      const first = createDeferred();
      const second = createDeferred();
      let tests: FlushableTest[] = [{ ready: true, actual: notifications, expected: notifications, deferred: first }];
      const assert = assertDeepEqual(() => tests);

      tests = flush(tests, assert);
      tests = [...tests, { ready: true, actual: subscriptions, expected: subscriptions, deferred: second }];
      tests = flush(tests, assert);

      expect(first.resolve).toHaveBeenCalledTimes(1);
      expect(second.resolve).toHaveBeenCalledTimes(1);
      expect(tests).toEqual([]);
    });

    it('should resolve deferred tests across multiple flushes of a real TestScheduler', () => {
      const scheduler: TestScheduler = new TestScheduler(assertDeepEqual(() => scheduler['flushTests']));
      const pending = (): FlushableTest[] => scheduler['flushTests'];
      const first = createDeferred();
      const second = createDeferred();

      scheduler.expectObservable(of('a')).toBe('(a|)');
      pending()[0].deferred = first;
      scheduler.flush();

      scheduler.expectObservable(of('b')).toBe('(b|)');
      pending()[0].deferred = second;
      scheduler.flush();

      expect(first.resolve).toHaveBeenCalledTimes(1);
      expect(second.resolve).toHaveBeenCalledTimes(1);
      expect(pending()).toEqual([]);
    });
  });
});
