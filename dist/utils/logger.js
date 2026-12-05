"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.LogLevel = void 0;
var LogLevel;
(function (LogLevel) {
    LogLevel[LogLevel["DEBUG"] = 0] = "DEBUG";
    LogLevel[LogLevel["INFO"] = 1] = "INFO";
    LogLevel[LogLevel["WARN"] = 2] = "WARN";
    LogLevel[LogLevel["ERROR"] = 3] = "ERROR";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
class Logger {
    getTimestamp() {
        return new Date().toISOString();
    }
    format(level, message, meta) {
        const metaStr = meta ? ` | ${typeof meta === 'object' ? JSON.stringify(meta) : meta}` : '';
        return `[${this.getTimestamp()}] [${level}] ${message}${metaStr}`;
    }
    debug(message, meta) {
        if (process.env.NODE_ENV !== 'production') {
            console.debug(this.format('DEBUG', message, meta));
        }
    }
    info(message, meta) {
        console.info(this.format('INFO', message, meta));
    }
    warn(message, meta) {
        console.warn(this.format('WARN', message, meta));
    }
    error(message, error) {
        const errorDetails = error instanceof Error ? `${error.message}\n${error.stack}` : error;
        console.error(this.format('ERROR', message, errorDetails));
    }
}
exports.logger = new Logger();
//# sourceMappingURL=logger.js.map