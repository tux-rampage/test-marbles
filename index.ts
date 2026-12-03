import { ColdObservable } from './src/rxjs/cold-observable';
import { HotObservable } from './src/rxjs/hot-observable';
import { Scheduler } from './src/rxjs/scheduler';
import { stripAlignmentChars } from './src/rxjs/strip-alignment-chars';
import { Subscription, Observable, isObservable } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import { Mutex } from 'async-mutex';

export type ObservableWithSubscriptions<T = any> = ColdObservable<T> | HotObservable<T>;
export type ExpectedObservable<T> =
  T extends Observable<infer U> ? ObservableWithSubscriptions<U> : ObservableWithSubscriptions;

export { Scheduler } from './src/rxjs/scheduler';

const isTestObservable = (value: any): value is ObservableWithSubscriptions =>
  value instanceof HotObservable || value instanceof ColdObservable;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace jest {
    interface Matchers<R extends void | Promise<void>, T> {
      toBeObservable(observable: ExpectedObservable<T>, subscription?: string | null): R;
      toHaveSubscriptions(marbles: string | string[]): R;
      toHaveNoSubscriptions(): R;
      toBeMarble(marble: string): R;
      toSatisfyOnFlush(func: () => void): R;
    }
  }
}

declare module 'expect' {
  interface Matchers<R extends void | Promise<void>, T> {
    toBeObservable(observable: ExpectedObservable<T>, subscription?: string | null): R;
    toHaveSubscriptions(marbles: string | string[]): R;
    toHaveNoSubscriptions(): R;
    toBeMarble(marble: string): R;
    toSatisfyOnFlush(func: () => void): R;
  }
}

export function hot<T>(marbles: string, values: Record<string, T>, error?: object): HotObservable<T>;
export function hot(marbles: string, values?: undefined, error?: object): HotObservable<string>;
export function hot<T>(marbles: string, values?: Record<string, T>, error?: object): HotObservable<T> {
  return new HotObservable(stripAlignmentChars(marbles), values, error);
}

export function cold<T>(marbles: string, values: Record<string, T>, error?: object): ColdObservable<T>;
export function cold(marbles: string, values?: undefined, error?: object): ColdObservable<string>;
export function cold<T>(marbles: string, values?: Record<string, T>, error?: object): ColdObservable<T> {
  return new ColdObservable(stripAlignmentChars(marbles), values, error);
}

export function time(marbles: string): number {
  return Scheduler.get().createTime(stripAlignmentChars(marbles));
}

export function schedule(work: () => void, delay: number): Subscription {
  return Scheduler.get().schedule(work, delay);
}

const dummyResult = () => ({
  message: () => '',
  pass: true,
});

const failNoObservable = (actual: any) => ({
  message: () => `expected ${typeof actual} to be an observable`,
  pass: false,
});

const failNoTestObservable = (actual: any) => ({
  message: () => `expected ${typeof actual} to be a hot or cold observable`,
  pass: false,
});

expect.extend({
  toHaveSubscriptions(actual: ObservableWithSubscriptions, marbles: string | string[]) {
    if (!isTestObservable(actual)) {
      return failNoTestObservable(actual);
    }

    const sanitizedMarbles = Array.isArray(marbles) ? marbles.map(stripAlignmentChars) : stripAlignmentChars(marbles);
    Scheduler.get().expectSubscriptions(actual.getSubscriptions()).toBe(sanitizedMarbles);
    return dummyResult();
  },

  toHaveNoSubscriptions(actual: ObservableWithSubscriptions) {
    if (!isTestObservable(actual)) {
      return failNoTestObservable(actual);
    }

    Scheduler.get().expectSubscriptions(actual.getSubscriptions()).toBe([]);
    return dummyResult();
  },

  toBeObservable(actual, expected: ObservableWithSubscriptions, subscription?: string | null) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    Scheduler.get()
      .expectObservable(actual, typeof subscription === 'string' ? stripAlignmentChars(subscription) : subscription)
      .toBe(expected.marbles, expected.values, expected.error);

    return dummyResult();
  },

  toBeMarble(actual: Observable<string>, marbles: string) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    Scheduler.get().expectObservable(actual).toBe(stripAlignmentChars(marbles));
    return dummyResult();
  },

  toSatisfyOnFlush(actual: any, func: () => void) {
    if (!isObservable(actual)) {
      return failNoObservable(actual);
    }

    Scheduler.get().expectObservable(actual);
    // tslint:disable:no-string-literal
    const flushTests = Scheduler.get()['flushTests'];
    flushTests[flushTests.length - 1].ready = true;
    onFlush.push(func);
    return dummyResult();
  },
});

let onFlush: (() => void)[] = [];

// Scheduler will use global scope, therefor we need to lock it
const mutex = new Mutex();

/**
 * Wraps the test into a marble test
 */
export function marbleTest<T>(test: () => T): () => Promise<T> {
  return async function () {
    return await mutex.runExclusive(async () => {
      if (!Scheduler.instance) {
        Scheduler.init();
      }

      onFlush = [];

      const result = await Scheduler.get().run(() => {
        TestScheduler.frameTimeFactor = 10;
        return test();
      });

      onFlush.forEach((postFlush) => postFlush());
      onFlush.splice(0);

      Scheduler.reset();

      return result;
    });
  };
}
