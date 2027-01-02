# Contributing to Homaic House Record Format

Thanks for helping. This page covers the three things that help most: reporting a bug, suggesting an idea, and running the tests.

## Report a bug

Open an issue at [github.com/homaic/house-record-format/issues](https://github.com/homaic/house-record-format/issues). Include:

- your Node.js version
- what you expected and what happened
- which command, schema or archive file was involved, such as `validate-archive.mjs` or `SPEC.md`
- the command output or error message, if you have it

Before you paste anything, remove tokens, passwords, serial numbers and your address.

## Suggest an idea

Open an issue that describes the problem you want solved and what you would like to see. Say which part of the format, schema or validator it would touch.

## Outside code

We welcome bug reports and ideas. We are not taking outside code yet, so please don't open a pull request with a code change. An issue that describes the change is the most useful way to help.

## When you can expect a reply

We look at issues as we can. We can't promise a reply time yet.

## Run the tests

Use Node.js 22, the version our automated checks use. No dependencies need to be installed. From the folder you cloned:

```
node scripts/validate-archive.mjs examples/671-lincoln
node --test tests/validate-archive.test.mjs
node --test tests/spec-table-list.test.mjs
node --test tests/permission-v0.test.mjs
```

The same checks run automatically on every pull request.

## License

Homaic House Record Format is licensed under Apache-2.0. See [LICENSE](LICENSE).
