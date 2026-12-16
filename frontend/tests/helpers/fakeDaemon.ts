import { EventEmitter } from 'events';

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
