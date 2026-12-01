import { Link, useSearchParams } from 'react-router';
import { InviteJoin } from '@/pages/InviteJoin';

export function JoinTeam() {
  const [params] = useSearchParams();
  const token = params.get('token');
  if (token) return <InviteJoin key={token} token={token} />;
  return (
    <main className="mx-auto max-w-md space-y-3 px-6 py-12">
      <h1 className="text-lg font-semibold">초대 링크가 필요합니다</h1>
      <p className="text-sm text-muted-foreground">프로젝트 참여는 팀장이 공유한 초대 링크에서 시작할 수 있어요.</p>
      <Link to="/" className="text-sm underline">홈으로 돌아가기</Link>
    </main>
  );
}
