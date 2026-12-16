import { equals } from '@vitest/expect';
import { Marblizer } from './marblizer';
import { SubscriptionLog, TestMessages } from './rxjs/types';

export interface ExpectationResult {
  pass: boolean;
  message: () => string;
  actual?: any;
  expected?: any;
  meta?: object;
}

export interface MatcherResult {
  pass: boolean;
  type: keyof CustomTestMatchers | 'isSubscriptionLogArray';
  actual?: any;
  expected?: any;
}

function isSubscriptionLogArray(value: any[]): value is SubscriptionLog[] {
  return value.length === 0 || value[0].subscribedFrame !== undefined;
}

function canMarblize(...messages: TestMessages[]) {
  return messages.every(isMessagesMarblizable);
}

function isMessagesMarblizable(messages: TestMessages): boolean {
  return messages.every(
    ({ notification }) =>
      notification.kind === 'C' ||
      (notification.kind === 'E' && notification.error === 'error') ||
      (notification.kind === 'N' && isCharacter(notification.value))
  );
}

function isCharacter(value: any): boolean {
  return (
    (typeof value === 'string' && value.length === 1) || (value !== undefined && JSON.stringify(value).length === 1)
  );
}

const customTestMatchers = {
  toBeNotifications(actual: TestMessages, expected: TestMessages): MatcherResult {
    let actualMarble: string | TestMessages = actual;
    let expectedMarble: string | TestMessages = expected;
    if (canMarblize(actual, expected)) {
      actualMarble = Marblizer.marblize(actual);
      expectedMarble = Marblizer.marblize(expected);
    }

    const pass = equals(actualMarble, expectedMarble);

    return {
      pass,
      type: 'toBeNotifications',
      actual: actualMarble,
      expected: expectedMarble,
    };
  },

  toBeSubscriptions(actual: any[], expected: SubscriptionLog[]): MatcherResult {
    if (!isSubscriptionLogArray(actual)) {
      return {
        pass: false,
        type: 'isSubscriptionLogArray',
        actual,
      };
    }

    const actualMarbleArray = Marblizer.marblizeSubscriptions(actual);
    const expectedMarbleArray = Marblizer.marblizeSubscriptions(expected);

    const pass = subscriptionsPass(actualMarbleArray, expectedMarbleArray);

    return {
      pass,
      type: 'toBeSubscriptions',
      actual: actualMarbleArray,
      expected: expectedMarbleArray,
    };
  },

  toHaveEmptySubscriptions(actual: SubscriptionLog[] | undefined): MatcherResult {
    const pass = !(actual && actual.length > 0);

    let marbles: string[] = [];

    if (actual && actual.length > 0) {
      marbles = Marblizer.marblizeSubscriptions(actual);
    }

    return {
      pass,
      type: 'toHaveEmptySubscriptions',
      actual: marbles,
    };
  },
};

function subscriptionsPass(actualMarbleArray: string[], expectedMarbleArray: string[]): boolean {
  if (actualMarbleArray.length !== expectedMarbleArray.length) {
    return false;
  }
  let pass = true;
  for (const actualMarble of actualMarbleArray) {
    if (!expectedMarbleArray.includes(actualMarble)) {
      pass = false;
      break;
    }
  }
  return pass;
}

type CustomTestMatchers = typeof customTestMatchers;
export type MatchersFor<T> = {
  [K in keyof CustomTestMatchers]: CustomTestMatchers[K] extends (v: T, ...args: infer Args) => MatcherResult
    ? (...args: Args) => MatcherResult
    : never;
};

export function match<T>(value: T): MatchersFor<T> {
  return Object.entries(customTestMatchers).reduce(
    (result, [key, matcher]: [string, (...args: any[]) => MatcherResult]): MatchersFor<T> => {
      return {
        ...result,
        [key]: (...args: any[]) => matcher(value, ...args),
      };
    },
    {} as MatchersFor<T>
  );
}
