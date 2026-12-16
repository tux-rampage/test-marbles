import { Mutex } from 'async-mutex';
import { TestScheduler } from 'rxjs/testing';
import { Scheduler } from './rxjs/scheduler';

// Scheduler will use global scope, therefor we need to lock it
const mutex = new Mutex();

export type TestFunc = (...args: any[]) => any;
export type MarbleTestFunc<F extends TestFunc> = (...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>;

/**
 * Wraps the test into a marble test
 */
export function marbleTest<F extends TestFunc>(test: F): MarbleTestFunc<F> {
  return async function (...args: Parameters<F>) {
    return await mutex.runExclusive(async () => {
      if (!Scheduler.instance) {
        Scheduler.init();
      }

      const result = await Scheduler.get().run(async () => {
        TestScheduler.frameTimeFactor = 10;
        return test(...args);
      });

      await Promise.all(
        Scheduler.getFlushedTests()
          .map(({ ready, deferred }) => (ready ? (deferred?.promise ?? null) : null))
          .filter((promise) => promise !== null)
      );

      Scheduler.reset();
      return result;
    });
  };
}
