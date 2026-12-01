-- 직원 본인 근무 기록 삭제 (2026-12-01, Jay Kim 요청)
-- 직원이 같은 근무를 실수로 두 번 넣었을 때, 기록 화면(PIN 확인 후)에서 본인 기록을 지울 수 있게 한다.
-- PIN 검증은 emp_update_shift 와 같은 check_emp_pin (본인 PIN 또는 마스터 PIN).
-- 본인(employee_id 일치) 기록만 삭제 가능.
-- Supabase SQL Editor에 전체 붙여넣고 Run 한 번이면 됩니다.

create or replace function emp_delete_shift(p_emp uuid, p_pin text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not check_emp_pin(p_emp, p_pin) then return false; end if;
  delete from shifts where id = p_id and employee_id = p_emp;
  return found;
end $$;

grant execute on function emp_delete_shift(uuid, text, uuid) to anon;

notify pgrst, 'reload schema';
