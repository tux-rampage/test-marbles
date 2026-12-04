import { TestMessages, SubscriptionLog, FlushableTestsProvider } from './types';

import { ExpectationResult, match} from '../internal-matchers';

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

// TODO: Refactor to deferred

export function assertDeepEqual(pendingTests: FlushableTestsProvider) {
  let currentIndex = 0;

  return (actual: MessageOrSubscription, expected: MessageOrSubscription) => {
    if (!expected) {
      return;
    }

    const readyTests = pendingTests().filter((test) => test.ready);
    const currentTest = readyTests[currentIndex++];

    if (!currentTest?.deferred) {
      return;
    }

    try {
      currentTest.deferred.resolve(evaluateDeepEqual(actual, expected));
    } catch (e) {
      currentTest.deferred.reject(e);
    }
  };
}

export function evaluateDeepEqual(actual: MessageOrSubscription, expected: MessageOrSubscription): ExpectationResult {
  if (actualIsSubscriptionsAndExpectedIsEmpty(actual, expected)) {
    return match(actual).toHaveEmptySubscriptions();
  } else if (expectedIsSubscriptionLogArray(actual, expected)) {
    return match(actual).toBeSubscriptions(expected);
  }

  return match(actual).toBeNotifications(expected);
}
