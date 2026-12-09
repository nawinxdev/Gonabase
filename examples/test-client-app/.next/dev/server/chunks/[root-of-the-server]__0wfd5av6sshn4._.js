module.exports=["[project]/src/app/api/auth/login/route.ts [app-route] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "POST",
    ()=>POST
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [app-route] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gonabase$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/gonabase.ts [app-route] (ecmascript)");
;
;
const GONABASE_URL = ("TURBOPACK compile-time value", "http://localhost:5000") || "http://localhost:5000";
async function POST(req) {
    try {
        const body = await req.json();
        const loginRes = await fetch(`${GONABASE_URL}/api/v1/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: body.email,
                password: body.password
            }),
            cache: "no-store"
        });
        const loginJson = await loginRes.json();
        if (!loginRes.ok || !loginJson.data?.accessToken) {
            return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
                step: "gonabase_login",
                status: loginRes.status,
                ...loginJson
            }, {
                status: loginRes.status
            });
        }
        const accessToken = loginJson.data.accessToken;
        const verifyResult = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gonabase$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["sdkVerifyToken"])(accessToken);
        let userResult = null;
        if (verifyResult.ok && verifyResult.body.data?.claims?.userId) {
            userResult = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$gonabase$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["sdkGetUser"])(verifyResult.body.data.claims.userId);
        }
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            status: "success",
            login: {
                httpStatus: loginRes.status,
                accessToken,
                user: loginJson.data.user
            },
            sdkVerifyToken: verifyResult,
            sdkGetUser: userResult
        });
    } catch (error) {
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$app$2d$route$5d$__$28$ecmascript$29$__["NextResponse"].json({
            status: "error",
            message: error instanceof Error ? error.message : "Login integration failed"
        }, {
            status: 500
        });
    }
}
}),"[project]/src/lib/gonabase.ts [app-route] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "sdkGetAppConfig",
    ()=>sdkGetAppConfig,
    "sdkGetUser",
    ()=>sdkGetUser,
    "sdkVerifyToken",
    ()=>sdkVerifyToken
]);
const GONABASE_URL = ("TURBOPACK compile-time value", "http://localhost:5000") || "http://localhost:5000";
const PUBLISHABLE_KEY = ("TURBOPACK compile-time value", "pk_dev_mlPoMRD8HHGFKeR9mKWUlBuklS_HxCzZ") || "";
const SECRET_KEY = process.env.GONABASE_SECRET_KEY || "";
async function sdkVerifyToken(token) {
    const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/auth/verify-token`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-API-Key": SECRET_KEY
        },
        body: JSON.stringify({
            token
        }),
        cache: "no-store"
    });
    const json = await res.json();
    return {
        ok: res.ok,
        status: res.status,
        body: json
    };
}
async function sdkGetUser(userId) {
    const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/users/${encodeURIComponent(userId)}`, {
        method: "GET",
        headers: {
            "X-API-Key": SECRET_KEY
        },
        cache: "no-store"
    });
    const json = await res.json();
    return {
        ok: res.ok,
        status: res.status,
        body: json
    };
}
async function sdkGetAppConfig() {
    const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/app-config`, {
        method: "GET",
        headers: {
            "X-GoNaBase-Publishable-Key": PUBLISHABLE_KEY
        },
        cache: "no-store"
    });
    const json = await res.json();
    return {
        ok: res.ok,
        status: res.status,
        body: json
    };
}
}),"[externals]/crypto [external] (crypto, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),"[externals]/next/dist/compiled/next-server/app-page-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-page-turbo.runtime.dev.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js"));

module.exports = mod;
}),"[externals]/next/dist/compiled/next-server/app-route-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-route-turbo.runtime.dev.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/action-async-storage.external.js [external] (next/dist/server/app-render/action-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/action-async-storage.external.js", () => require("next/dist/server/app-render/action-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/after-task-async-storage.external.js [external] (next/dist/server/app-render/after-task-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/after-task-async-storage.external.js", () => require("next/dist/server/app-render/after-task-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/runtime-reacts.external.js [external] (next/dist/server/runtime-reacts.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/runtime-reacts.external.js", () => require("next/dist/server/runtime-reacts.external.js"));

module.exports = mod;
}),"[externals]/next/dist/shared/lib/no-fallback-error.external.js [external] (next/dist/shared/lib/no-fallback-error.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/shared/lib/no-fallback-error.external.js", () => require("next/dist/shared/lib/no-fallback-error.external.js"));

module.exports = mod;
}),"[externals]/node:stream [external] (node:stream, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),"[externals]/path [external] (path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
})];

//# sourceMappingURL=%5Broot-of-the-server%5D__0wfd5av6sshn4._.js.map