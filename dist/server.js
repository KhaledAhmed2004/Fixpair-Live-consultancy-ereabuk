"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/ban-ts-comment */
/* eslint-disable @typescript-eslint/no-explicit-any */
const colors_1 = __importDefault(require("colors"));
const mongoose_1 = __importDefault(require("mongoose"));
const socket_io_1 = require("socket.io");
const app_1 = __importDefault(require("./app"));
const config_1 = __importDefault(require("./config"));
const cors_1 = require("./config/cors");
const seedAdmin_1 = require("./DB/seedAdmin");
const socketHelper_1 = require("./helpers/socketHelper");
const logger_1 = require("./shared/logger");
const process_1 = __importDefault(require("process"));
const cron_1 = __importDefault(require("./app/cron"));
const billing_service_1 = require("./app/modules/payment/billing.service");
//uncaught exception
process_1.default.on('uncaughtException', error => {
    logger_1.errorLogger.error('UnhandleException Detected', error);
    process_1.default.exit(1);
});
let server;
function main() {
    return __awaiter(this, void 0, void 0, function* () {
        const port = typeof config_1.default.port === 'number'
            ? config_1.default.port
            : Number(config_1.default.port) || 5000;
        const ip = config_1.default.ip_address || '0.0.0.0';
        // 1. Immediately start HTTP Server so port 5000 is open,
        // health checks pass, Nginx proxy functions, and CORS preflights are handled.
        server = app_1.default.listen(port, ip, () => {
            logger_1.logger.info(colors_1.default.yellow(`♻️  Application listening on port:${port} (host: ${ip})`));
        });
        // 2. Initialize Socket.IO
        const io = new socket_io_1.Server(server, {
            pingTimeout: 60000,
            cors: cors_1.corsOptions,
        });
        socketHelper_1.socketHelper.socket(io);
        //@ts-ignore
        global.io = io;
        // 3. Connect to Database asynchronously without blocking the web listener
        try {
            if (!config_1.default.database_url) {
                throw new Error('DATABASE_URL is not configured in .env! Please check your environment variables.');
            }
            if (config_1.default.database_url.includes('<username>')) {
                throw new Error('DATABASE_URL still contains placeholder "<username>" from .env.example! Please update your .env or GitHub Secret ENV_FILE.');
            }
            logger_1.logger.info(colors_1.default.cyan('Connecting to MongoDB database...'));
            yield mongoose_1.default.connect(config_1.default.database_url);
            logger_1.logger.info(colors_1.default.green('🚀 Database connected successfully'));
            //Seed Super Admin after database connection is successful
            yield (0, seedAdmin_1.seedSuperAdmin)();
            // Initialize cron jobs
            (0, cron_1.default)();
            // Recover billing sessions after restart
            yield billing_service_1.BillingService.recoverBilling();
        }
        catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            logger_1.errorLogger.error(colors_1.default.red(`🤢 Failed to connect Database: ${errorMsg}`));
            console.error('DATABASE_CONNECTION_ERROR:', error);
            if ((error === null || error === void 0 ? void 0 : error.name) === 'MongooseServerSelectionError') {
                logger_1.errorLogger.error(colors_1.default.yellow('👉 TIP: MongoDB Atlas connection timed out (30s). Please ensure your EC2 IP is whitelisted in MongoDB Atlas Network Access (or set 0.0.0.0/0).'));
            }
        }
        //handle unhandleRejection
        process_1.default.on('unhandledRejection', error => {
            if (server) {
                server.close(() => {
                    logger_1.errorLogger.error('UnhandleRejection Detected', error);
                    process_1.default.exit(1);
                });
            }
            else {
                process_1.default.exit(1);
            }
        });
    });
}
main();
//SIGTERM
process_1.default.on('SIGTERM', () => {
    logger_1.logger.info('SIGTERM IS RECEIVE');
    if (server) {
        server.close();
    }
});
