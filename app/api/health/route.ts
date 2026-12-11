import { studioEnv } from "@/lib/env";
export function GET(){
  return Response.json({app:"prasara-creative-studio",status:"ok",coreConfigured:Boolean(studioEnv())},{headers:{"Cache-Control":"no-store"}});
}
