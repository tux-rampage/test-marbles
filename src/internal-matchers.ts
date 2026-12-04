import { Marblizer } from './marblizer';
import { SubscriptionLog, TestMessages } from './rxjs/types';

export interface ExpectationResult {
  pass: boolean;
  message: () => string;
  actual?: any;
  expected?: any;
  meta?: object;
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
  toBeNotifications(actual: TestMessages, expected: TestMessages): ExpectationResult {
    const state = expect.getState();
    const utils = state.utils;

    let actualMarble: string | TestMessages = actual;
    let expectedMarble: string | TestMessages = expected;
    if (canMarblize(actual, expected)) {
      actualMarble = Marblizer.marblize(actual);
      expectedMarble = Marblizer.marblize(expected);
    }
    const pass = state.equals(actualMarble, expectedMarble);

    const message = pass
      ? () =>
          utils.matcherHint('.not.toBeNotifications') +
          '\n\n' +
          `Expected notifications to not be:\n` +
          `  ${utils.printExpected(expectedMarble)}\n` +
          `But got:\n` +
          `  ${utils.printReceived(actualMarble)}`
      : () => {
          const diffString = utils.diff(expectedMarble, actualMarble, {
            expand: true,
          });
          return (
            utils.matcherHint('.toBeNotifications') +
            '\n\n' +
            `Expected notifications to be:\n` +
            `  ${utils.printExpected(expectedMarble)}\n` +
            `But got:\n` +
            `  ${utils.printReceived(actualMarble)}` +
            (diffString ? `\n\nDifference:\n\n${diffString}` : '')
          );
        };

    return { message, pass };
  },

  toBeSubscriptions(actual: any[], expected: SubscriptionLog[]): ExpectationResult {
    const state = expect.getState();

    if (!isSubscriptionLogArray(actual)) {
      return {
        message: () =>
          state.utils.matcherHint('.toBeSubscriptions') +
          '\n\n' +
          `Expected subscription points, but got:\n` +
          `  ${state.utils.printReceived(actual)}`,
        pass: false,
      };
    }

    const actualMarbleArray = Marblizer.marblizeSubscriptions(actual);
    const expectedMarbleArray = Marblizer.marblizeSubscriptions(expected);

    const pass = subscriptionsPass(actualMarbleArray, expectedMarbleArray);
    const message = pass
      ? () =>
          state.utils.matcherHint('.not.toHaveSubscriptions') +
          '\n\n' +
          `Expected observable to not have the following subscription points:\n` +
          `  ${state.utils.printExpected(expectedMarbleArray)}\n` +
          `But got:\n` +
          `  ${state.utils.printReceived(actualMarbleArray)}`
      : () => {
          const diffString = state.utils.diff(expectedMarbleArray, actualMarbleArray, {
            expand: true,
          });
          return (
            state.utils.matcherHint('.toHaveSubscriptions') +
            '\n\n' +
            `Expected observable to have the following subscription points:\n` +
            `  ${state.utils.printExpected(expectedMarbleArray)}\n` +
            `But got:\n` +
            `  ${state.utils.printReceived(actualMarbleArray)}` +
            (diffString ? `\n\nDifference:\n\n${diffString}` : '')
          );
        };

    return { message, pass };
  },

  toHaveEmptySubscriptions(actual: SubscriptionLog[] | undefined): ExpectationResult {
    const state = expect.getState();

    const pass = !(actual && actual.length > 0);
    let marbles: string[];
    if (actual && actual.length > 0) {
      marbles = Marblizer.marblizeSubscriptions(actual);
    }
    const message = pass
      ? () =>
          state.utils.matcherHint('.not.toHaveNoSubscriptions') +
          '\n\n' +
          `Expected observable to have at least one subscription point, but got nothing` +
          state.utils.printReceived('')
      : () =>
          state.utils.matcherHint('.toHaveNoSubscriptions') +
          '\n\n' +
          `Expected observable to have no subscription points\n` +
          `But got:\n` +
          `  ${state.utils.printReceived(marbles)}\n\n`;
    return { message, pass };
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
  [K in keyof CustomTestMatchers]: CustomTestMatchers[K] extends (v: T, ...args: infer Args) => ExpectationResult
    ? (...args: Args) => ExpectationResult
    : never;
};

export function match<T>(value: T): MatchersFor<T> {
  return Object.entries(customTestMatchers).reduce(
    (result, [key, matcher]: [string, (...args: any[]) => ExpectationResult]): MatchersFor<T> => {
      return {
        ...result,
        [key]: (...args: any[]) => matcher(value, ...args),
      };
    },
    {} as MatchersFor<T>
  );
}
