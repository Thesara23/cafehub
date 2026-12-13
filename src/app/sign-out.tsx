"use client";
export default function SignOut(){return <button className="nav-button" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});location.href="/"}}>Sign out</button>}
