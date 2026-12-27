import { NextResponse } from "next/server";
import { AuthorizationError, requireRequestedRole } from "@/lib/access";
import { prisma } from "@/lib/prisma";
export async function GET(req: Request){try{const user=await requireRequestedRole(req,"CUSTOMER");const orders=await prisma.order.findMany({where:{customerId:user.id},include:{cafe:{select:{name:true,slug:true}},lines:true,events:{orderBy:{createdAt:"asc"}}},orderBy:{createdAt:"desc"},take:50});return NextResponse.json(orders)}catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.code,code:error.code},{status:error.status});throw error}}
