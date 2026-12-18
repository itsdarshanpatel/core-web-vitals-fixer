# Speedwright Core Web Vitals Fixer

Test a page with Google PageSpeed Insights and get a prioritised list of **WordPress-specific fixes** (settings, snippets, .htaccess rules) for LCP, INP and CLS.

**Use it:** https://itsdarshanpatel.github.io/core-web-vitals-fixer/

- Real-user (field) data when Google has it, lab data otherwise
- Fixes ordered by Lighthouse's own estimated savings
- Copy the whole report as Markdown for your developer or client
- Optional personal API key if the shared free quota is used up
- Static page, no server, nothing stored

## Tests

```
node test.js
```

MIT licence. By [Darshan Patel](https://itsdarshanpatel.com), WordPress developer.
