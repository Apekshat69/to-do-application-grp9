const http = require('http');
const app = require('./src/app');

function request(server, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const options = {
      hostname: '127.0.0.1',
      port: addr.port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json,
        });
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTrashTests() {
  console.log('====================================================');
  console.log('   TaskFlow Task 5: Trash & Recovery API Suite');
  console.log('====================================================\n');

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const results = [];

  function record(num, name, passed, details) {
    const symbol = passed ? '✅ PASS' : '❌ FAIL';
    console.log(`${symbol} [${num}] ${name}: ${details}`);
    results.push({ num, name, passed, details });
  }

  try {
    const ts = Date.now();
    const u1Res = await request(server, 'POST', '/api/auth/register', {}, {
      fullName: 'Trash Tester One',
      email: `trash_u1_${ts}@taskflow.dev`,
      password: 'Password123!',
    });
    const u2Res = await request(server, 'POST', '/api/auth/register', {}, {
      fullName: 'Trash Tester Two',
      email: `trash_u2_${ts}@taskflow.dev`,
      password: 'Password123!',
    });

    const u1Token = u1Res.body.token;
    const u2Token = u2Res.body.token;
    const h1 = { Authorization: `Bearer ${u1Token}` };
    const h2 = { Authorization: `Bearer ${u2Token}` };

    // 1. Unauthorized & Empty Trash initial state
    const unauthTrash = await request(server, 'GET', '/api/tasks/trash');
    const emptyInitial = await request(server, 'GET', '/api/tasks/trash', h1);
    const emptyDeleteInitial = await request(server, 'DELETE', '/api/tasks/trash', h1);
    record(
      1,
      'Auth Guard & Empty Trash Initial State',
      unauthTrash.status === 401 &&
        emptyInitial.status === 200 &&
        Array.isArray(emptyInitial.body.tasks) &&
        emptyInitial.body.tasks.length === 0 &&
        emptyDeleteInitial.status === 200 &&
        emptyDeleteInitial.body.deletedCount === 0,
      `Unauth=${unauthTrash.status}, InitialCount=${emptyInitial.body.tasks?.length}, EmptyDeleteCount=${emptyDeleteInitial.body.deletedCount}`
    );

    // Create 2 tasks for User 1, 1 task for User 2
    const t1Res = await request(server, 'POST', '/api/tasks', h1, {
      title: 'Trash Test Alpha',
      category: 'Work',
      priority: 'High',
    });
    const t2Res = await request(server, 'POST', '/api/tasks', h1, {
      title: 'Trash Test Beta',
      category: 'Study',
      priority: 'Low',
    });
    const u2tRes = await request(server, 'POST', '/api/tasks', h2, {
      title: 'User 2 Private Task',
      category: 'Personal',
      priority: 'Medium',
    });
    const t1Id = t1Res.body.task.id;
    const t2Id = t2Res.body.task.id;
    const u2tId = u2tRes.body.task.id;

    // 2. Soft delete t1 & verify exclusion from normal list & stats
    const softDel = await request(server, 'DELETE', `/api/tasks/${t1Id}`, h1);
    const activeList = await request(server, 'GET', '/api/tasks', h1);
    const getDeletedById = await request(server, 'GET', `/api/tasks/${t1Id}`, h1);
    const statsAfterDel = await request(server, 'GET', '/api/tasks/stats', h1);
    record(
      2,
      'Soft Delete & Normal Listing Exclusion',
      softDel.status === 200 &&
        Boolean(softDel.body.task?.deletedAt) &&
        activeList.body.tasks.length === 1 &&
        activeList.body.tasks[0].id == t2Id &&
        getDeletedById.status === 404 &&
        statsAfterDel.body.stats.total === 1,
      `SoftDel=${softDel.status}, ActiveCount=${activeList.body.tasks?.length}, GetById=${getDeletedById.status}, StatsTotal=${statsAfterDel.body.stats?.total}`
    );

    // 3. Soft deleting already-trashed task returns 400
    const doubleSoftDel = await request(server, 'DELETE', `/api/tasks/${t1Id}`, h1);
    record(
      3,
      'Duplicate Soft Delete Rejected',
      doubleSoftDel.status === 400,
      `Status=${doubleSoftDel.status}, Message="${doubleSoftDel.body.message}"`
    );

    // 4. Get Trash + Search + User Isolation
    await request(server, 'DELETE', `/api/tasks/${u2tId}`, h2);
    const u1Trash = await request(server, 'GET', '/api/tasks/trash', h1);
    const u1TrashSearch = await request(server, 'GET', '/api/tasks/trash?search=Alpha', h1);
    const u1TrashNoMatch = await request(server, 'GET', '/api/tasks/trash?search=NonExistent', h1);
    const trashedItem = u1Trash.body.tasks?.[0];
    record(
      4,
      'Get Trash, Fields, Search & User Isolation',
      u1Trash.status === 200 &&
        u1Trash.body.tasks.length === 1 &&
        trashedItem.id == t1Id &&
        trashedItem.title === 'Trash Test Alpha' &&
        Boolean(trashedItem.category) &&
        Boolean(trashedItem.priority) &&
        Boolean(trashedItem.deletedAt) &&
        Boolean(trashedItem.deletedOn) &&
        u1TrashSearch.body.tasks.length === 1 &&
        u1TrashNoMatch.body.tasks.length === 0,
      `TrashCount=${u1Trash.body.tasks?.length}, SearchHit=${u1TrashSearch.body.tasks?.length}, SearchMiss=${u1TrashNoMatch.body.tasks?.length}`
    );

    // 5. Cross-user restore & permanent delete blocked (404)
    const crossRestore = await request(server, 'PATCH', `/api/tasks/${u2tId}/restore`, h1);
    const crossPermDel = await request(server, 'DELETE', `/api/tasks/${u2tId}/permanent`, h1);
    record(
      5,
      'Cross-User Restore & Permanent Delete Blocked',
      crossRestore.status === 404 && crossPermDel.status === 404,
      `CrossRestore=${crossRestore.status}, CrossPermDelete=${crossPermDel.status}`
    );

    // 6. Restore task & verify reappearance in normal list; restoring active task returns 400
    const restoreRes = await request(server, 'PATCH', `/api/tasks/${t1Id}/restore`, h1);
    const restoreActiveRes = await request(server, 'PATCH', `/api/tasks/${t1Id}/restore`, h1);
    const activeAfterRestore = await request(server, 'GET', '/api/tasks', h1);
    const trashAfterRestore = await request(server, 'GET', '/api/tasks/trash', h1);
    record(
      6,
      'Restore Task & Reject Restoring Active Task',
      restoreRes.status === 200 &&
        restoreActiveRes.status === 400 &&
        activeAfterRestore.body.tasks.length === 2 &&
        trashAfterRestore.body.tasks.length === 0,
      `Restore=${restoreRes.status}, RestoreActive=${restoreActiveRes.status}, Active=${activeAfterRestore.body.tasks?.length}, Trash=${trashAfterRestore.body.tasks?.length}`
    );

    // 7. Permanent delete only works on trashed task (400 if active, 200 if trashed, 404 after)
    const permActive = await request(server, 'DELETE', `/api/tasks/${t1Id}/permanent`, h1);
    await request(server, 'DELETE', `/api/tasks/${t1Id}`, h1);
    const permTrashed = await request(server, 'DELETE', `/api/tasks/${t1Id}/permanent`, h1);
    const permAgain = await request(server, 'DELETE', `/api/tasks/${t1Id}/permanent`, h1);
    const trashAfterPermanent = await request(server, 'GET', '/api/tasks/trash', h1);
    const getAfterPermanent = await request(server, 'GET', `/api/tasks/${t1Id}`, h1);
    record(
      7,
      'Permanent Delete Lifecycle (Active -> Trashed -> Gone)',
      permActive.status === 400 &&
        permTrashed.status === 200 &&
        permTrashed.body.success === true &&
        permAgain.status === 404 &&
        Array.isArray(trashAfterPermanent.body.tasks) &&
        trashAfterPermanent.body.tasks.every((task) => String(task.id) !== String(t1Id)) &&
        getAfterPermanent.status === 404,
      `PermActive=${permActive.status}, PermTrashed=${permTrashed.status}, PermAgain=${permAgain.status}, TrashAfter=${trashAfterPermanent.body.tasks?.length}, GetAfter=${getAfterPermanent.status}`
    );

    // 8. Empty Trash removes only current user's trashed tasks
    await request(server, 'DELETE', `/api/tasks/${t2Id}`, h1);
    const emptyRes = await request(server, 'DELETE', '/api/tasks/trash', h1);
    const u1TrashAfterEmpty = await request(server, 'GET', '/api/tasks/trash', h1);
    const u2TrashAfterEmpty = await request(server, 'GET', '/api/tasks/trash', h2);
    record(
      8,
      'Empty Trash Scoped Strictly to Authenticated User',
      emptyRes.status === 200 &&
        emptyRes.body.deletedCount === 1 &&
        u1TrashAfterEmpty.body.tasks.length === 0 &&
        u2TrashAfterEmpty.body.tasks.length === 1,
      `DeletedCount=${emptyRes.body.deletedCount}, U1Trash=${u1TrashAfterEmpty.body.tasks?.length}, U2TrashPreserved=${u2TrashAfterEmpty.body.tasks?.length}`
    );

    // 9. Invalid Task ID validation
    const badId1 = await request(server, 'DELETE', '/api/tasks/abc', h1);
    const badId2 = await request(server, 'PATCH', '/api/tasks/-5/restore', h1);
    const badId3 = await request(server, 'DELETE', '/api/tasks/0/permanent', h1);
    record(
      9,
      'Invalid Task ID Validation',
      badId1.status === 400 && badId2.status === 400 && badId3.status === 400,
      `abc=${badId1.status}, -5=${badId2.status}, 0=${badId3.status}`
    );
  } finally {
    server.close();
  }

  console.log('\n====================================================');
  const allPassed = results.every((r) => r.passed);
  console.log(`Summary: ${results.filter((r) => r.passed).length}/${results.length} Trash Tests Passed`);
  console.log('====================================================\n');
  process.exit(allPassed ? 0 : 1);
}

runTrashTests().catch((err) => {
  console.error('Fatal Trash Test Error:', err);
  process.exit(1);
});
