import { Mutex } from 'async-mutex';
import { TestScheduler } from 'rxjs/testing';
import { Scheduler } from './rxjs/scheduler';

// Scheduler will use global scope, therefor we need to lock it
const mutex = new Mutex();

/**
 * Wraps the test into a marble test
 */
export function marbleTest<T>(test: () => T | Promise<T>): () => Promise<T> {
  return async function () {
    return await mutex.runExclusive(async () => {
      if (!Scheduler.instance) {
        Scheduler.init();
      }

      const result = await Scheduler.get().run(async () => {
        TestScheduler.frameTimeFactor = 10;
        return test();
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
