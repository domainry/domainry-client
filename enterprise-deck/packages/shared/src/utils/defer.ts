export class Defer<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;
  reject!: (reason: string | Error) => void;

  constructor() {
    this.promise = new Promise((resolve, reject) => {
      this.resolve = resolve;
      this.reject = reject;
    });
  }
}
