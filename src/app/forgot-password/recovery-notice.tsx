export function RecoveryNotice({ message }: { message: string }) {
  return <p className="notice neutral" role="status">{message}</p>;
}
