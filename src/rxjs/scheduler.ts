import { Observable } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import { ExpectationResult } from '../internal-matchers';

import { assertDeepEqual } from './assert-deep-equal';
import { FlushableTest, TestMessages } from './types';

export type OnFlush = () => void;
export interface PendingOnFlush {
  onFlush(): void;
  promise?: Promise<ExpectationResult>;
}

const noop = (): void => {};

export class Scheduler {
  public static instance: Scheduler | null;

  private onFlush: PendingOnFlush[] = [];
  private flushedTests: FlushableTest[] = [];

  private constructor(private scheduler: TestScheduler) {
    const origFlush = scheduler.flush;
    const afterFlush = () => {
      this.onFlush.forEach(({ onFlush, promise }) => {
        onFlush();

        if (promise) {
          this.flushedTests.push({
            ready: true,
            deferred: {
              reject: noop,
              resolve: noop,
              promise,
            },
          });
        }
      });

      this.onFlush = [];
    };
    const beforeFlush = () => {
      this.flushedTests = Scheduler.getPendingTests();
    };

    // This is a dirty workaround for deferring tests async and make them occur in the actually calling expect
    scheduler.flush = function () {
      beforeFlush();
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

  public static getFlushedTests(): FlushableTest[] {
    return Scheduler.instance?.flushedTests ?? [];
  }

  public static reset(): void {
    Scheduler.instance = null;
  }

  public static addOnFlush(onFlush: OnFlush, promise?: Promise<ExpectationResult>): void {
    if (!Scheduler.instance) {
      throw new Error('Scheduler is not initialized');
    }

    Scheduler.instance.onFlush.push({ onFlush, promise });
  }

  public static materializeInnerObservable(observable: Observable<any>, outerFrame: number): TestMessages {
    const scheduler = Scheduler.get();
    // @ts-expect-error to avoid code duplication
    return scheduler.materializeInnerObservable(observable, outerFrame);
  }
}
