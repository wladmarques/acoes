"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dbTransactionMutex = exports.AsyncMutex = void 0;
class AsyncMutex {
    mutex = Promise.resolve();
    lock() {
        let begin = () => { };
        this.mutex = this.mutex.then(() => {
            return new Promise(begin);
        });
        return new Promise(res => {
            begin = res;
        });
    }
    async runExclusive(callback) {
        const release = await this.lock();
        try {
            return await callback();
        }
        finally {
            release();
        }
    }
}
exports.AsyncMutex = AsyncMutex;
exports.dbTransactionMutex = new AsyncMutex();
//# sourceMappingURL=mutex.js.map