import type { MockInstance } from 'vitest';
import { Marblizer } from '../src/marblizer';
import { match } from '../src/internal-matchers';
import { SubscriptionLog, TestMessages } from '../src/rxjs/types';

describe('internal matchers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('toBeSubscriptions', () => {
    const actual: SubscriptionLog[] = [
      { subscribedFrame: 30, unsubscribedFrame: 60 },
      { subscribedFrame: 10, unsubscribedFrame: 50 },
    ];
    const expected: SubscriptionLog[] = [{ subscribedFrame: 30, unsubscribedFrame: 60 }];

    let marblizeSubscriptions: MockInstance<typeof Marblizer.marblizeSubscriptions>;

    beforeEach(() => {
      marblizeSubscriptions = vi.spyOn(Marblizer, 'marblizeSubscriptions');
    });

    it('should marblize both actual and expected subscriptions', () => {
      marblizeSubscriptions.mockReturnValueOnce([]).mockReturnValueOnce([]);

      match(actual).toBeSubscriptions(expected);

      expect(marblizeSubscriptions).toHaveBeenCalledTimes(2);
      expect(marblizeSubscriptions).toHaveBeenNthCalledWith(1, actual);
      expect(marblizeSubscriptions).toHaveBeenNthCalledWith(2, expected);
    });

    it('should fail when the number of subscriptions differs', () => {
      marblizeSubscriptions.mockReturnValueOnce(['--^--!']).mockReturnValueOnce(['--^--!', '--^--!']);

      expect(match(actual).toBeSubscriptions(expected)).toEqual({
        pass: false,
        type: 'toBeSubscriptions',
        actual: ['--^--!'],
        expected: ['--^--!', '--^--!'],
      });
    });

    it('should pass when the subscriptions are the same set regardless of order', () => {
      marblizeSubscriptions.mockReturnValueOnce(['--^--!', '^--!']).mockReturnValueOnce(['^--!', '--^--!']);

      expect(match(actual).toBeSubscriptions(expected)).toEqual({
        pass: true,
        type: 'toBeSubscriptions',
        actual: ['--^--!', '^--!'],
        expected: ['^--!', '--^--!'],
      });
    });

    it('should fail when the subscriptions differ', () => {
      marblizeSubscriptions.mockReturnValueOnce(['--^--!', '--^---!']).mockReturnValueOnce(['--^--!', '--^--!']);

      expect(match(actual).toBeSubscriptions(expected)).toEqual({
        pass: false,
        type: 'toBeSubscriptions',
        actual: ['--^--!', '--^---!'],
        expected: ['--^--!', '--^--!'],
      });
    });

    it('should pass for two empty subscription arrays', () => {
      expect(match([]).toBeSubscriptions([])).toEqual({
        pass: true,
        type: 'toBeSubscriptions',
        actual: [],
        expected: [],
      });
    });

    it('should fail with type "isSubscriptionLogArray" when actual is not a subscription log array', () => {
      const notSubscriptions = [{ frame: 10 }];

      expect(match(notSubscriptions).toBeSubscriptions(expected)).toEqual({
        pass: false,
        type: 'isSubscriptionLogArray',
        actual: notSubscriptions,
      });
      expect(marblizeSubscriptions).not.toHaveBeenCalled();
    });
  });

  describe('toBeNotifications', () => {
    const actual: TestMessages = [
      { frame: 30, notification: { kind: 'N', value: 'b' } },
      { frame: 110, notification: { kind: 'N', value: 'e' } },
    ];
    const expected: TestMessages = [{ frame: 30, notification: { kind: 'N', value: 'b' } }];

    let marblize: MockInstance<typeof Marblizer.marblize>;

    beforeEach(() => {
      marblize = vi.spyOn(Marblizer, 'marblize');
    });

    it('should marblize both actual and expected notifications', () => {
      marblize.mockReturnValueOnce('').mockReturnValueOnce('');

      match(actual).toBeNotifications(expected);

      expect(marblize).toHaveBeenCalledTimes(2);
      expect(marblize).toHaveBeenNthCalledWith(1, actual);
      expect(marblize).toHaveBeenNthCalledWith(2, expected);
    });

    it('should pass when the marbles are equal', () => {
      marblize.mockReturnValueOnce('---a---b|').mockReturnValueOnce('---a---b|');

      expect(match(actual).toBeNotifications(expected)).toEqual({
        pass: true,
        type: 'toBeNotifications',
        actual: '---a---b|',
        expected: '---a---b|',
      });
    });

    it('should fail when the marbles differ', () => {
      marblize.mockReturnValueOnce('---a---b|').mockReturnValueOnce('---a----b|');

      expect(match(actual).toBeNotifications(expected)).toEqual({
        pass: false,
        type: 'toBeNotifications',
        actual: '---a---b|',
        expected: '---a----b|',
      });
    });

    it('should marblize when there is a completion notification', () => {
      marblize.mockReturnValueOnce('').mockReturnValueOnce('');

      match(actual).toBeNotifications([...expected, { frame: 40, notification: { kind: 'C' } }]);

      expect(marblize).toHaveBeenCalledTimes(2);
    });

    it('should marblize when there is a default error notification', () => {
      marblize.mockReturnValueOnce('').mockReturnValueOnce('');

      match(actual).toBeNotifications([...expected, { frame: 40, notification: { kind: 'E', error: 'error' } }]);

      expect(marblize).toHaveBeenCalledTimes(2);
    });

    it('should marblize when values serialize to a single character', () => {
      marblize.mockReturnValueOnce('').mockReturnValueOnce('');

      match(actual).toBeNotifications([...expected, { frame: 40, notification: { kind: 'N', value: 0 } }]);

      expect(marblize).toHaveBeenCalledTimes(2);
    });

    it('should compare raw messages when there is a non-default error notification', () => {
      const expectedWithError: TestMessages = [...expected, { frame: 40, notification: { kind: 'E', error: 'A' } }];

      expect(match(actual).toBeNotifications(expectedWithError)).toEqual({
        pass: false,
        type: 'toBeNotifications',
        actual,
        expected: expectedWithError,
      });
      expect(marblize).not.toHaveBeenCalled();
    });

    it('should compare raw messages when values are not single characters', () => {
      const messages: TestMessages = [{ frame: 10, notification: { kind: 'N', value: { foo: 'bar' } } }];

      expect(match(messages).toBeNotifications([...messages])).toEqual({
        pass: true,
        type: 'toBeNotifications',
        actual: messages,
        expected: messages,
      });
      expect(marblize).not.toHaveBeenCalled();
    });

    it('should fail when raw messages differ', () => {
      const actualMessages: TestMessages = [{ frame: 10, notification: { kind: 'N', value: { foo: 'bar' } } }];
      const expectedMessages: TestMessages = [{ frame: 10, notification: { kind: 'N', value: { foo: 'baz' } } }];

      expect(match(actualMessages).toBeNotifications(expectedMessages)).toEqual({
        pass: false,
        type: 'toBeNotifications',
        actual: actualMessages,
        expected: expectedMessages,
      });
    });
  });

  describe('toHaveEmptySubscriptions', () => {
    const actual: SubscriptionLog[] = [{ subscribedFrame: 30, unsubscribedFrame: 60 }];

    let marblizeSubscriptions: MockInstance<typeof Marblizer.marblizeSubscriptions>;

    beforeEach(() => {
      marblizeSubscriptions = vi.spyOn(Marblizer, 'marblizeSubscriptions');
    });

    it('should fail and return the marblized subscriptions when not empty', () => {
      marblizeSubscriptions.mockReturnValueOnce(['--^--!']);

      expect(match(actual).toHaveEmptySubscriptions()).toEqual({
        pass: false,
        type: 'toHaveEmptySubscriptions',
        actual: ['--^--!'],
      });
      expect(marblizeSubscriptions).toHaveBeenCalledTimes(1);
      expect(marblizeSubscriptions).toHaveBeenCalledWith(actual);
    });

    it('should pass when the subscriptions are undefined', () => {
      expect(match(undefined).toHaveEmptySubscriptions()).toEqual({
        pass: true,
        type: 'toHaveEmptySubscriptions',
        actual: [],
      });
      expect(marblizeSubscriptions).not.toHaveBeenCalled();
    });

    it('should pass when the subscriptions are empty', () => {
      expect(match([]).toHaveEmptySubscriptions()).toEqual({
        pass: true,
        type: 'toHaveEmptySubscriptions',
        actual: [],
      });
      expect(marblizeSubscriptions).not.toHaveBeenCalled();
    });
  });
});
