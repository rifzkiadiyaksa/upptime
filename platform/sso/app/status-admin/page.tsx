import {headers} from 'next/headers';
import {redirect,forbidden} from 'next/navigation';
import {centralSession} from '@/lib/account-session';
import {query} from '@/lib/db';
import {allowedAdmin} from '@/lib/status/core.mjs';
export default async function StatusAdmin(){
 const session=await centralSession(await headers());
 if(!session)redirect('/login?continue=https%3A%2F%2Fsso.rifzki.my.id%2Fstatus-admin');
 const [user]=await query<{role:string;banned:boolean}>('select role,banned from "user" where id=$1',[session.user.id]);
 if(!user||!allowedAdmin({...session.user,...user}))forbidden();
 redirect('/status-console/admin.html');
}
