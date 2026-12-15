import { ColdObservable } from './rxjs/cold-observable';
import { HotObservable } from './rxjs/hot-observable';
import { stripAlignmentChars } from './rxjs/strip-alignment-chars';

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
