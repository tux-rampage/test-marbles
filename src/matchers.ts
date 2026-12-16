import { isObservable, Observable, Subscription } from 'rxjs';
import { MatcherState } from 'vitest';
import { ExpectationResult, MatcherResult } from './internal-matchers';
import { ColdObservable } from './rxjs/cold-observable';
import { HotObservable } from './rxjs/hot-observable';
import { Scheduler } from './rxjs/scheduler';
import { stripAlignmentChars } from './rxjs/strip-alignment-chars';
import { DeferredFlushableTest } from './rxjs/types';

export type ObservableWithSubscriptions<T = any> = ColdObservable<T> | HotObservable<T>;
export type ExpectedObservable<T> =
  T extends Observable<infer U> ? ObservableWithSubscriptions<U> : ObservableWithSubscriptions;

type MessageBuilder = (result: MatcherResult) => string;

interface Deferred<T> {
  resolve: (value: T) => void;
  reject: (error: any) => void;
}

const noop = () => {};

const isTestObservable = (value: any): value is ObservableWithSubscriptions =>
  value instanceof HotObservable || value instanceof ColdObservable;

const failNoObservable = (actual: any) => ({
  message: () => `expected ${typeof actual} to be an observable`,
  pass: false,
});

const failNoTestObservable = (actual: any) => ({
  message: () => `expected ${typeof actual} to be a hot or cold observable`,
  pass: false,
});

function createDeferredResult(toMessage: MessageBuilder): DeferredFlushableTest {
  const deferred: DeferredFlushableTest = {
    resolve: () => {},
    reject: () => {},
    promise: undefined as any,
  };

  let complete = false;

  const unlessComplete = <F extends (...args: any[]) => void>(fn: F): F =>
    ((...args: Parameters<F>): ReturnType<F> | void => {
      if (!complete) {
        complete = true;
        return (fn as any)(...args);
      }
    }) as F;

  deferred.promise = new Promise<ExpectationResult>((resolve, reject) => {
    deferred.resolve = unlessComplete((r: MatcherResult) =>
      resolve({
        pass: r.pass,
        message: () => toMessage(r),
      })
    );
    deferred.reject = unlessComplete(reject);
  });

  return deferred;
}

function lastAddedTest() {
  const pending = Scheduler.getPendingTests();

  if (pending.length === 0) {
    throw new Error('No pending rxjs tests found! Library change?');
  }

  return pending[pending.length - 1];
}

function deferResult(toMessage: MessageBuilder): Promise<ExpectationResult> {
  const deferred = createDeferredResult(toMessage);
  lastAddedTest().deferred = deferred;
  return deferred.promise;
}

const createMessageBuilder =
  (name: string, context: MatcherState): MessageBuilder =>
  (result) => {
    const { utils, isNot } = context;
    const prefix = utils.matcherHint(name, undefined, undefined, { isNot });
    const expected = utils.printExpected(result.expected);
    const received = utils.printReceived(result.actual);

    let message = `Expected: ${expected}\nReceived: ${received}`;

    switch (result.type) {
      case 'isSubscriptionLogArray':
        message = `Expected an subscription log array, but received: ${received}`;
        break;
      case 'toBeNotifications':
        message = isNot
          ? `Expected observable not to match\nUnexpected: ${expected}\nReceived:   ${received}`
          : `Expected observable to match\nExpected: ${expected}\nReceived: ${received}`;
        break;
      case 'toBeSubscriptions':
        message = isNot
          ? `Expected observable not have subscriptions\nUnexpected: ${expected}\nReceived:   ${received}`
          : `Expected observable to have subscriptions\nExpected: ${expected}\nReceived: ${received}`;
        break;
      case 'toHaveEmptySubscriptions':
        message = isNot
          ? `Expected observable to have subscriptions, but received none.`
          : `Expected observable have no subscriptions\nReceived: ${received}`;
        break;
    }

    return `${prefix}\n\n${message}`;
  };

expect.extend({
  toHaveSubscriptions(actual: ObservableWithSubscriptions, marbles: string | string[]) {
    if (!isTestObservable(actual)) {
      return failNoTestObservable(actual);
    }

    const sanitizedMarbles = Array.isArray(marbles) ? marbles.map(stripAlignmentChars) : stripAlignmentChars(marbles);
    Scheduler.get().expectSubscriptions(actual.getSubscriptions()).toBe(sanitizedMarbles);

    return deferResult(createMessageBuilder('toHaveSubscriptions', this));
  },

  toHaveNoSubscriptions(actual: ObservableWithSubscriptions) {
    if (!isTestObservable(actual)) {
      return failNoTestObservable(actual);
    }

    Scheduler.get().expectSubscriptions(actual.getSubscriptions()).toBe([]);
    return deferResult(createMessageBuilder('toHaveNoSubscriptions', this));
  },

  toBeObservable(actual, expected: ObservableWithSubscriptions, subscription?: string | null) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    Scheduler.get()
      .expectObservable(actual, typeof subscription === 'string' ? stripAlignmentChars(subscription) : subscription)
      .toBe(expected.marbles, expected.values, expected.error);

    return deferResult(createMessageBuilder('toBeObservable', this));
  },

  toBeMarble(actual: Observable<string>, marbles: string) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    Scheduler.get().expectObservable(actual).toBe(stripAlignmentChars(marbles));
    return deferResult(createMessageBuilder('toBeMarble', this));
  },

  toSatisfyOnFlush(actual: any, func: () => void | Promise<void>) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    let sub: Subscription | undefined;

    Scheduler.get().schedule(() => {
      sub = actual.subscribe(() => {});
    }, 0);

    const asyncFunc = async () => await func();
    const deferred: Deferred<ExpectationResult> = {
      resolve: noop,
      reject: noop,
    };

    const promise = new Promise<ExpectationResult>((resolve, reject) => {
      deferred.resolve = resolve;
      deferred.reject = reject;
    });

    Scheduler.addOnFlush(() => {
      asyncFunc()
        .then(() =>
          deferred.resolve({
            pass: true,
            message: () =>
              this.isNot
                ? 'Expected to not satisfy function after flush, but it did'
                : 'Expected to satisfy function after flush',
          })
        )
        .catch((err) => {
          if (this.isNot) {
            deferred.resolve({
              pass: false,
              message: () => 'Expected to not satisfy function after flush',
            });
          } else {
            deferred.reject(err);
          }
        });

      sub?.unsubscribe();
    });

    return promise;
  },
});
