import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export async function GET(req: Request){const user=await currentUser(req);if(!user)return NextResponse.json({error:"Sign in required."},{status:401});const orders=await prisma.order.findMany({where:{customerId:user.id},include:{cafe:{select:{name:true,slug:true}},lines:true,events:{orderBy:{createdAt:"asc"}}},orderBy:{createdAt:"desc"},take:50});return NextResponse.json(orders)}
