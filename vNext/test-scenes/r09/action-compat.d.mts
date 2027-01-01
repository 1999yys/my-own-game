export function readActor<T extends {id:string}>(record:T):T & {schema:1;head:string;clothing:string;profile:string}
