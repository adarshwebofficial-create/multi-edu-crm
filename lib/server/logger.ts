import pino from "pino";

const isDev =
  typeof process !== "undefined" && process.env.NODE_ENV !== "production";

const transport = isDev
  ? {
      transport: {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "HH:MM:ss Z",
          ignore: "pid,hostname",
        },
      } as const,
    }
  : {};

const rootLogger = pino(
  {
    name: "expecto-edu-crm",
    level: isDev ? "debug" : "info",
    redact: {
      paths: [
        "password",
        "passwordHash",
        "token",
        "secret",
        "authorization",
        "cookie",
        "set-cookie",
        "*.password",
        "*.passwordHash",
        "*.token",
        "*.secret",
        "email",
        "phone",
        "req.body.password",
        "req.body.confirmPassword",
        "headers.authorization",
        "headers.cookie",
      ],
      censor: "[REDACTED]",
    },
    base: undefined,
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    ...transport,
  },
  isDev ? undefined : undefined
);

export type LogContext = Record<string, unknown>;

function sanitize(ctx: LogContext | undefined): LogContext | undefined {
  if (!ctx) return undefined;
  const safe: LogContext = {};
  for (const [k, v] of Object.entries(ctx)) {
    if (k.toLowerCase().includes("password") || k.toLowerCase() === "secret") {
      safe[k] = "[REDACTED]";
    } else {
      safe[k] = v;
    }
  }
  return safe;
}

export const logger = {
  debug(msg: string, ctx?: LogContext) {
    const s = sanitize(ctx);
    if (s) rootLogger.debug(s, msg);
    else rootLogger.debug(msg);
  },
  info(msg: string, ctx?: LogContext) {
    const s = sanitize(ctx);
    if (s) rootLogger.info(s, msg);
    else rootLogger.info(msg);
  },
  warn(msg: string, ctx?: LogContext) {
    const s = sanitize(ctx);
    if (s) rootLogger.warn(s, msg);
    else rootLogger.warn(msg);
  },
  error(msg: string, ctx?: LogContext) {
    const s = sanitize(ctx);
    if (s) rootLogger.error(s, msg);
    else rootLogger.error(msg);
  },
  fatal(msg: string, ctx?: LogContext) {
    const s = sanitize(ctx);
    if (s) rootLogger.fatal(s, msg);
    else rootLogger.fatal(msg);
  },
  child(bindings: LogContext) {
    const safe = sanitize(bindings) ?? {};
    const child = rootLogger.child(safe);
    return {
      debug(msg: string, ctx?: LogContext) {
        const s = sanitize(ctx);
        if (s) child.debug(s, msg);
        else child.debug(msg);
      },
      info(msg: string, ctx?: LogContext) {
        const s = sanitize(ctx);
        if (s) child.info(s, msg);
        else child.info(msg);
      },
      warn(msg: string, ctx?: LogContext) {
        const s = sanitize(ctx);
        if (s) child.warn(s, msg);
        else child.warn(msg);
      },
      error(msg: string, ctx?: LogContext) {
        const s = sanitize(ctx);
        if (s) child.error(s, msg);
        else child.error(msg);
      },
      fatal(msg: string, ctx?: LogContext) {
        const s = sanitize(ctx);
        if (s) child.fatal(s, msg);
        else child.fatal(msg);
      },
    };
  },
};

export type Logger = typeof logger;
