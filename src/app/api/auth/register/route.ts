import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
const schema=z.object({name:z.string().trim().min(1).max(100),email:z.email().transform(v=>v.toLowerCase()),password:z.string().min(10).max(200)});
export async function POST(req:Request){const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Enter your name, a valid email, and a password of at least 10 characters."},{status:400});try{const user=await prisma.user.create({data:{...parsed.data,passwordHash:await bcrypt.hash(parsed.data.password,12)}});await createSession(user.id);return NextResponse.json({id:user.id,name:user.name},{status:201})}catch(e){if(typeof e==="object"&&e&&"code" in e&&e.code==="P2002")return NextResponse.json({error:"An account already uses this email."},{status:409});throw e}}
