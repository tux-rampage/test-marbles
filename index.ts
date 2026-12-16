export * from './src/observables';
export * from './src/helpers';
export * from './src/marble-test';
export { Scheduler } from './src/rxjs/scheduler';

import './src/matchers';

import type { ExpectedObservable, ObservableWithSubscriptions } from './src/matchers';
export { ExpectedObservable, ObservableWithSubscriptions };

declare module 'vitest' {
  interface Matchers<R extends void | Promise<void>, T> {
    toBeObservable(observable: ExpectedObservable<T>, subscription?: string | null): R;
    toHaveSubscriptions(marbles: string | string[]): R;
    toHaveNoSubscriptions(): R;
    toBeMarble(marble: string): R;
    toSatisfyOnFlush(func: () => void): R;
  }
}
