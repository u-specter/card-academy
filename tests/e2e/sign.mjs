import crypto from 'node:crypto'; import fs from 'node:fs';
import { signPass } from '../../server/src/entitlement.js';
const pk = crypto.createPrivateKey({ key: Buffer.from(fs.readFileSync(process.env.HOME+'/.config/card-academy/entitlement-key.txt','utf8').trim(),'base64'), format:'der', type:'pkcs8' });
const [sub, plan='premium', iatOff='0', ttl='259200'] = process.argv.slice(2);
const iat = Math.floor(Date.now()/1000) + Number(iatOff);
process.stdout.write(signPass({ v:1, sub, plan, iat, exp: iat + Number(ttl) }, pk));
