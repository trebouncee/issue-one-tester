import assert from 'node:assert/strict';
import {parseReceipt} from '../js/receipt.js';
const sample=`Beyond Comics
Order confirmation
12/31/2026
Static #1 Cover A $3.99 Qty 2
Miles Morales Spider-Man #3 $4.99
Watchmen TPB $19.99
Subtotal $32.96
Tax $2.00
Total $34.96
Static #1 Cover A $3.99 Qty 2`;
const rows=parseReceipt(sample);
assert.deepEqual(rows,[
 {title:'Static',issueLabel:'1',variant:'Cover A',amount:'3.99',quantity:2},
 {title:'Miles Morales Spider-Man',issueLabel:'3',variant:'',amount:'4.99',quantity:1},
 {title:'Watchmen TPB',issueLabel:'',variant:'',amount:'19.99',quantity:1}
]);
assert.deepEqual(parseReceipt('Beyond Comics\nSubtotal $10\nTax $1\nTotal $11'),[]);
assert.equal(parseReceipt('Batman #2\nCover B\nQty: 3\n$4.99')[0].quantity,3);
console.log('Receipt parser: three items, dedupe, totals, multiline passed.');
