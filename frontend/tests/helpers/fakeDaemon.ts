import { EventEmitter } from 'events';

/** A spawned daemon stand-in: events on the process and its stdio, and a stdin that records writes. */
export const makeFakeDaemon = () =>
  Object.assign(new EventEmitter(), {
    pid: 4242,
    stdin: Object.assign(new EventEmitter(), {
      write: jest.fn(),
      end: jest.fn(),
    }),
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });
