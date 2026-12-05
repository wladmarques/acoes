"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardHtml = getDashboardHtml;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
let cachedHtml = null;
function getDashboardHtml() {
    if (cachedHtml && process.env.NODE_ENV === 'production') {
        return cachedHtml;
    }
    const possiblePaths = [
        path_1.default.join(__dirname, 'dashboard.html'),
        path_1.default.join(__dirname, '../../src/web/views/dashboard.html'),
        path_1.default.resolve(process.cwd(), 'src/web/views/dashboard.html'),
        path_1.default.resolve(process.cwd(), 'dist/web/views/dashboard.html')
    ];
    for (const p of possiblePaths) {
        if (fs_1.default.existsSync(p)) {
            cachedHtml = fs_1.default.readFileSync(p, 'utf-8');
            return cachedHtml;
        }
    }
    return '<h1>Painel FiveM</h1><p>Arquivo dashboard.html não encontrado.</p>';
}
//# sourceMappingURL=dashboardHtml.js.map