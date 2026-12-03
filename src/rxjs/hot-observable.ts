import { Observable } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { Scheduler } from './scheduler';
import { SubscriptionLog } from './types';

export class HotObservable<T = any> extends Observable<T> {
  source: ReturnType<TestScheduler['createHotObservable']>;
  constructor(
    public marbles: string,
    public values?: Record<string, T>,
    public error?: any
  ) {
    super();

    this.source = Scheduler.get().createHotObservable(marbles, values, error) as any;
  }

  getSubscriptions(): SubscriptionLog[] {
    return this.source.subscriptions;
  }
}
