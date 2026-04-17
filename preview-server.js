const http = require("http");
const fs = require("fs");
const path = require("path");

const host = "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const root = __dirname;

const mimeTypes = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml; charset=utf-8"
};

function sendFile(filePath, response) {
    fs.readFile(filePath, (error, data) => {
        if (error) {
            response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
            response.end("Server xatolikka uchradi.");
            return;
        }

        const extension = path.extname(filePath).toLowerCase();
        response.writeHead(200, {
            "Content-Type": mimeTypes[extension] || "application/octet-stream"
        });
        response.end(data);
    });
}

const server = http.createServer((request, response) => {
    const baseUrl = `http://${request.headers.host || `${host}:${port}`}`;
    const requestUrl = new URL(request.url || "/", baseUrl);
    const pathname = decodeURIComponent(requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname);
    const safePath = path.normalize(path.join(root, pathname));

    if (!safePath.startsWith(root)) {
        response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Ruxsat berilmagan manzil.");
        return;
    }

    fs.stat(safePath, (error, stats) => {
        if (error) {
            response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            response.end("Sahifa topilmadi.");
            return;
        }

        if (stats.isDirectory()) {
            sendFile(path.join(safePath, "index.html"), response);
            return;
        }

        sendFile(safePath, response);
    });
});

server.listen(port, host, () => {
    console.log(`Preview ready at http://${host}:${port}`);
});
