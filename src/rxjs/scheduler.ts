import { Observable } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import { ExpectationResult } from '../internal-matchers';

import { assertDeepEqual } from './assert-deep-equal';
import { FlushableTest, TestMessages } from './types';

export class Scheduler {
  public static instance: Scheduler | null;

  private constructor(private scheduler: TestScheduler) {
    const origFlush = scheduler.flush;
    const afterFlush = () => {};

    // This is a dirty workaround for deferring tests async and make them occur in the actually calling expect
    scheduler.flush = function () {
      origFlush.apply(this);
      afterFlush();
    };
  }

  public static init(): void {
    const scheduler = new TestScheduler(
      assertDeepEqual((): FlushableTest[] => {
        return scheduler['flushTests'];
      })
    );

    Scheduler.instance = new Scheduler(scheduler);
  }

  public static get(): TestScheduler {
    if (Scheduler.instance) {
      return Scheduler.instance.scheduler;
    }

    throw new Error('Scheduler is not initialized');
  }

  public static getPendingTests(): FlushableTest[] {
    const scheduler = Scheduler.get();
    return scheduler['flushTests'];
  }

  public static reset(): void {
    Scheduler.instance = null;
  }

  public static materializeInnerObservable(observable: Observable<any>, outerFrame: number): TestMessages {
    const scheduler = Scheduler.get();
    // @ts-expect-error to avoid code duplication
    return scheduler.materializeInnerObservable(observable, outerFrame);
  }
}
