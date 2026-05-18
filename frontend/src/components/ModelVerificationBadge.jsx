export default function ModelVerificationBadge({ verification }) {
  if (!verification) return null;
  const ok = verification.verified;
  return (
    <span className={`badge ${ok ? 'badge-verified' : 'badge-mismatch'}`}>
      {ok ? '✓' : '⚠'} {verification.message || verification.actual_model}
    </span>
  );
}
