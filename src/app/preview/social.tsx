"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Copy, Notify } from "./discovery";
import styles from "./preview.module.css";

type Post = {
  id: string;
  author: string;
  place: string;
  en: string;
  fa: string;
  audience?: string;
  media?: { url: string; kind: "image" | "video"; name: string };
};

const sample: Post[] = [
  { id: "roshan-morning", author: "Niloofar", place: "Roshan House", en: "Found a sunny seat before the lunch rush. Their cardamom latte is worth a slow morning.", fa: "پیش از شلوغی ظهر یک میز آفتابی پیدا کردم. لاته هل برای یک صبح آرام عالی است." },
  { id: "blue-door-courtyard", author: "Arman", place: "Blue Door Coffee", en: "The courtyard gets afternoon shade. I'm bringing a book next time.", fa: "حیاط عصرها سایه دارد. دفعه بعد کتابم را می‌آورم." },
];
const contacts = ["Niloofar", "Arman"];

export default function Social({ copy, notify }: { copy: Copy; notify: Notify }) {
  const [posts, setPosts] = useState(sample);
  const [follows, setFollows] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [filter, setFilter] = useState("all");
  const [comments, setComments] = useState<Record<string, string[]>>({});
  const [audience, setAudience] = useState("public");
  const [allowMessages, setAllowMessages] = useState(true);
  const [contact, setContact] = useState(contacts[0]);
  const [messages, setMessages] = useState<Record<string, string[]>>({});
  const [reports, setReports] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [shareUrl, setShareUrl] = useState("");
  const [uploadError, setUploadError] = useState(false);
  const mediaUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = mediaUrls.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = String(data.get("post") ?? "").trim();
    if (!text) return;
    const file = data.get("media");
    let media: Post["media"];
    setUploadError(false);
    if (file instanceof File && file.size) {
      const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : null;
      if (!kind || file.size > 20 * 1024 * 1024) { setUploadError(true); return; }
      const url = URL.createObjectURL(file);
      mediaUrls.current.push(url);
      media = { url, kind, name: file.name };
    }
    setPosts(current => [{ id: crypto.randomUUID(), author: "You", place: "", en: text, fa: text, audience, media }, ...current]);
    setFilter("all");
    event.currentTarget.reset();
  }

  function postText(event: FormEvent<HTMLFormElement>, field: string, send: (text: string) => void) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get(field) ?? "").trim();
    if (text) { send(text); event.currentTarget.reset(); }
  }

  const visible = posts.filter(post => !hidden.includes(post.id) && (
    filter === "all" || (filter === "following" && follows.includes(post.author)) || (filter === "saved" && saved.includes(post.id))
  ));

  return <section id="social" className={styles.section} aria-labelledby="social-title">
    <div className="sectionhead"><div><h2 id="social-title">{copy("Around the café", "دورهمی کافه")}</h2><p>{copy("Stories, conversations, and café friends.", "داستان‌ها، گفت‌وگوها و دوستان کافه‌گرد.")}</p></div></div>
    <div className={styles.columns}>
      <div>
        <article className="panel">
          <h3>{copy("Create a post", "نوشتن پست")}</h3>
          <form onSubmit={publish}>
            <label className="field">{copy("Post text", "متن پست")}<textarea name="post" rows={3} maxLength={500} required/></label>
            <label className="field">{copy("Optional photo or video · up to 20 MB", "عکس یا ویدیوی اختیاری · تا ۲۰ مگابایت")}<input name="media" type="file" accept="image/*,video/*"/></label>
            <button className="btn">{copy("Publish in preview", "انتشار آزمایشی")}</button>
          </form>
          {uploadError && <p className="notice error" role="alert">{copy("Choose a photo or video under 20 MB.", "یک عکس یا ویدیوی زیر ۲۰ مگابایت انتخاب کنید.")}</p>}
        </article>
        <div className="filters" aria-label={copy("Feed filters", "فیلترهای خوراک")}>
          {([["all", "Feed", "خوراک"], ["following", "Following", "دنبال‌شده‌ها"], ["saved", "Saved", "ذخیره‌شده‌ها"]] as const).map(([key, en, fa]) =>
            <button type="button" className={`chip ${filter === key ? "active" : ""}`} key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{copy(en, fa)}</button>)}
        </div>
        {visible.length === 0 && <p className="empty">{copy("No posts match this filter yet.", "هنوز پستی در این فیلتر نیست.")}</p>}
        {visible.map(post => {
          const following = follows.includes(post.author);
          const isSaved = saved.includes(post.id);
          const own = post.author === "You";
          return <article className="panel" key={post.id} id={post.id}>
            <div className={styles.byline}><strong>{own ? copy("You", "شما") : post.author}</strong>
              <span className="small">{own ? post.audience === "followers" ? copy("Followers", "دنبال‌کنندگان") : copy("Public", "عمومی") : post.place}</span>
            </div>
            <p>{copy(post.en, post.fa)}</p>
            {post.media?.kind === "image" && <img className={styles.media} src={post.media.url} alt={post.media.name}/>}
            {post.media?.kind === "video" && <video className={styles.media} src={post.media.url} aria-label={post.media.name} controls playsInline preload="metadata"/>}
            <div className="order-actions">
              {!own && <button className="chip" type="button" aria-pressed={following} onClick={() => setFollows(current => following ? current.filter(name => name !== post.author) : [...current, post.author])}>{following ? copy("Following", "دنبال می‌کنید") : copy("Follow", "دنبال کردن")}</button>}
              <button className="chip" type="button" aria-pressed={isSaved} onClick={() => setSaved(current => isSaved ? current.filter(id => id !== post.id) : [...current, post.id])}>{isSaved ? copy("Saved", "ذخیره شد") : copy("Save", "ذخیره")}</button>
              {(own ? post.audience === "public" : true) && <button className="chip" type="button" onClick={() => {
                const url = new URL(location.href);
                url.hash = own ? "social" : post.id;
                setShareUrl(url.href);
              }}>{copy("Share", "اشتراک‌گذاری")}</button>}
              {!own && <button className="chip" type="button" disabled={reports.includes(post.id)} onClick={() => setReports(current => [...current, post.id])}>{reports.includes(post.id) ? copy("Reported", "گزارش شد") : copy("Report in preview", "گزارش آزمایشی")}</button>}
            </div>
            <ul className={styles.list}>{comments[post.id]?.map((comment, index) => <li key={index}>{comment}</li>)}</ul>
            <form onSubmit={event => postText(event, "comment", text => setComments(current => ({ ...current, [post.id]: [...(current[post.id] ?? []), text] })))}>
              <label className="field">{copy("Comment", "نظر")}<input name="comment" maxLength={240} required/></label>
              <button className="btn secondary">{copy("Add comment", "افزودن نظر")}</button>
            </form>
          </article>;
        })}
      </div>
      <div>
        {shareUrl && <article className="panel">
          <h3>{copy("Share a preview link", "اشتراک‌گذاری لینک پیش‌نمایش")}</h3>
          <label className="field">{copy("Copy this link", "این لینک را کپی کنید")}<input dir="ltr" value={shareUrl} readOnly onFocus={event => event.currentTarget.select()}/></label>
          <p className="small">{copy("Personal demo posts and media stay in this tab.", "پست‌ها و رسانه‌های شخصی نمونه فقط در همین زبانه می‌مانند.")}</p>
          <button className="btn secondary" type="button" onClick={() => setShareUrl("")}>{copy("Close", "بستن")}</button>
        </article>}
        <article className="panel">
          <h3>{copy("Privacy controls", "تنظیمات حریم خصوصی")}</h3>
          <label className="field">{copy("Audience for new posts", "مخاطبان پست‌های جدید")}<select value={audience} onChange={event => setAudience(event.target.value)}><option value="public">{copy("Public", "عمومی")}</option><option value="followers">{copy("Followers only", "فقط دنبال‌کنندگان")}</option></select></label>
          <label><input type="checkbox" checked={allowMessages} onChange={event => setAllowMessages(event.target.checked)}/> {copy("Allow demo messages", "فعال کردن پیام‌های نمونه")}</label>
        </article>
        <article className="panel">
          <h3>{copy("Messages", "پیام‌ها")}</h3>
          {allowMessages ? <>
            <label className="field">{copy("Conversation", "گفت‌وگو")}<select value={contact} onChange={event => setContact(event.target.value)}>{contacts.map(name => <option key={name}>{name}</option>)}</select></label>
            <p className="small">{copy("Want to try a café this weekend?", "آخر هفته دوست داری یک کافه جدید امتحان کنیم؟")}</p>
            <ul className={styles.list}>{messages[contact]?.map((message, index) => <li key={index}>{message}</li>)}</ul>
            <form onSubmit={event => postText(event, "message", text => {
              setMessages(current => ({ ...current, [contact]: [...(current[contact] ?? []), text] }));
              notify("Demo message added to the conversation.", "پیام نمونه به گفت‌وگو اضافه شد.");
            })}>
              <label className="field">{copy("Message", "پیام")}<input name="message" maxLength={400} required/></label>
              <button className="btn">{copy("Send in preview", "ارسال آزمایشی")}</button>
            </form>
          </> : <p className="small">{copy("Demo messages are paused.", "پیام‌های نمونه متوقف شده‌اند.")}</p>}
        </article>
        <article className="panel">
          <h3>{copy("Moderation preview", "پیش‌نمایش مدیریت گزارش‌ها")}</h3>
          {reports.length === 0 && <p className="small">{copy("Report a sample post to see it here.", "یک پست نمونه را گزارش کنید تا اینجا نمایش داده شود.")}</p>}
          {reports.map(id => <div className="orderrow" key={id}><strong>{posts.find(post => post.id === id)?.author}</strong>
            <button type="button" className="chip" onClick={() => setHidden(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])}>{hidden.includes(id) ? copy("Restore post", "بازگردانی پست") : copy("Hide post", "پنهان کردن پست")}</button>
            <button type="button" className="chip" onClick={() => setReports(current => current.filter(item => item !== id))}>{copy("Dismiss report", "بستن گزارش")}</button>
          </div>)}
        </article>
      </div>
    </div>
  </section>;
}
