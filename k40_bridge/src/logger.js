const fs = require('fs');
const path = require('path');

const pad = (value) => String(value).padStart(2, '0');

class Logger {
    constructor(filePath, consoleOutput = console) {
        this.filePath = filePath ? path.resolve(filePath) : null;
        this.consoleOutput = consoleOutput;
        if (this.filePath) {
            fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
        }
    }

    write(level, message, details) {
        const now = new Date();
        const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        const detailText = details === undefined
            ? ''
            : ` ${typeof details === 'string' ? details : JSON.stringify(details)}`;
        const line = `[${timestamp}] [${level}] ${message}${detailText}`;

        if (level === 'ERROR') this.consoleOutput.error(line);
        else if (level === 'WARN') this.consoleOutput.warn(line);
        else this.consoleOutput.log(line);

        if (this.filePath) {
            fs.appendFileSync(this.filePath, `${line}\n`, 'utf8');
        }
    }

    info(message, details) { this.write('INFO', message, details); }
    warn(message, details) { this.write('WARN', message, details); }
    error(message, details) { this.write('ERROR', message, details); }
}

module.exports = Logger;
