# F2-M1 final validation supplement

Adds route-level mocked tests against actual route source and draft acceptance cases. No application code changes. The tests mock authentication, Prisma and target authorization; they do not prove F1 enforcement or database behavior. Existing single-selection C-M4 facet contract is preserved. Official workbook integration and authenticated acceptance remain pending.

Run node --experimental-vm-modules --test scripts/ekp/p3/f2-m1-api.test.mjs.
