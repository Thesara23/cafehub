import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export async function GET(){const user=await currentUser();if(!user)return NextResponse.json({error:"Sign in required."},{status:401});const memberships=await prisma.membership.findMany({where:{userId:user.id,role:{in:["OWNER","KITCHEN"]}},select:{cafeId:true}});if(!memberships.length)return NextResponse.json({error:"Staff access required."},{status:403});const orders=await prisma.order.findMany({where:{cafeId:{in:memberships.map(m=>m.cafeId)},status:{in:["PENDING","ACCEPTED","PREPARING","READY"]}},include:{cafe:{select:{name:true}},lines:true},orderBy:{createdAt:"asc"},take:100});return NextResponse.json(orders)}
