// Beats beside the page: a browser slows the clocks of a page that nobody looks at down to one beat a second, but not those of a worker.
setInterval(() => postMessage(0), 8);
