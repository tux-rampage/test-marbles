import { match, MatcherResult } from '../internal-matchers';
import { FlushableTestsProvider, SubscriptionLog, TestMessages } from './types';

export type MessageOrSubscription = TestMessages | SubscriptionLog[];

function expectedIsSubscriptionLogArray(
  actual: MessageOrSubscription,
  expected: MessageOrSubscription
): expected is SubscriptionLog[] {
  return (
    (actual.length === 0 && expected.length === 0) ||
    (expected.length !== 0 && (expected[0] as any).subscribedFrame !== undefined)
  );
}

function actualIsSubscriptionsAndExpectedIsEmpty(
  actual: MessageOrSubscription,
  expected: MessageOrSubscription
): actual is SubscriptionLog[] {
  return expected.length === 0 && actual.length !== 0 && (actual[0] as any).subscribedFrame !== undefined;
}

export function assertDeepEqual(pendingTests: FlushableTestsProvider) {
  return (actual: MessageOrSubscription, expected: MessageOrSubscription) => {
    if (!expected) {
      return;
    }

    // rxjs passes test.actual and test.expected through as-is, so look the test up by identity.
    // Index-based tracking breaks across multiple flushes as rxjs reassigns flushTests on each flush.
    const currentTest = pendingTests().find(
      (test) => test.ready && test.actual === actual && test.expected === expected
    );

    if (!currentTest?.deferred) {
      const result = evaluateDeepEqual(actual, expected);

      if (!result.pass) {
        throw new Error(formatFailure(result));
      }

      return;
    }

    try {
      currentTest.deferred.resolve(evaluateDeepEqual(actual, expected));
    } catch (e) {
      currentTest.deferred.reject(e);
    }
  };
}

function formatFailure({ type, actual, expected }: MatcherResult): string {
  const received = JSON.stringify(actual);

  switch (type) {
    case 'isSubscriptionLogArray':
      return `Expected a subscription log array, but received: ${received}`;
    case 'toHaveEmptySubscriptions':
      return `Expected observable to have no subscriptions\nReceived: ${received}`;
    default:
      return `Expected: ${JSON.stringify(expected)}\nReceived: ${received}`;
  }
}

export function evaluateDeepEqual(actual: MessageOrSubscription, expected: MessageOrSubscription): MatcherResult {
  if (actualIsSubscriptionsAndExpectedIsEmpty(actual, expected)) {
    return match(actual).toHaveEmptySubscriptions();
  } else if (expectedIsSubscriptionLogArray(actual, expected)) {
    return match(actual).toBeSubscriptions(expected);
  }

  return match(actual).toBeNotifications(expected);
}
