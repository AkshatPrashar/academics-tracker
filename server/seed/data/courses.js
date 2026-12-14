/**
 * Demo courses in the VTU pattern: five modules per course, topics as substages, one
 * quiz per module. All material links point at public resources.
 */
const doc = (title, url) => ({ type: 'doc', title, url });
const art = (title, url) => ({ type: 'article', title, url });
const pdf = (title, url) => ({ type: 'pdf', title, url });
const lc = (slug, difficulty, optional = false) => ({
  title: slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '),
  difficulty,
  optional,
  resources: [{ type: 'leetcode', title: 'Solve on LeetCode', url: `https://leetcode.com/problems/${slug}/` }],
});
const q = (text, options, correctIndex, explanation = '') => ({ text, options, correctIndex, explanation });
const OSTEP = (file) => `https://pages.cs.wisc.edu/~remzi/OSTEP/${file}`;
const WIKI = (page) => `https://en.wikipedia.org/wiki/${page}`;
const MDN = (path) => `https://developer.mozilla.org/en-US/docs/${path}`;

export const COURSES = [
  {
    title: 'Operating Systems',
    subject: 'BCS303',
    targetYear: 3,
    owner: 0,
    status: 'published',
    description: 'Processes, threads, scheduling, synchronisation, memory and file systems. Five modules following the VTU scheme, each closed by a self-check quiz.',
    stages: [
      {
        code: 'M1', title: 'Introduction and Process Concepts',
        substages: [
          { title: 'What an operating system does; user versus kernel mode', resources: [pdf('OSTEP Ch 2: Introduction', OSTEP('intro.pdf'))] },
          { title: 'System calls and OS structure', resources: [art('Wikipedia: System call', WIKI('System_call'))] },
          { title: 'The process abstraction and process states', resources: [pdf('OSTEP Ch 4: The Process', OSTEP('cpu-intro.pdf'))] },
          { title: 'Process control block and context switching', resources: [pdf('OSTEP Ch 6: Limited Direct Execution', OSTEP('cpu-mechanisms.pdf'))] },
          { title: 'Process creation: fork, exec, wait', resources: [pdf('OSTEP Ch 5: Process API', OSTEP('cpu-api.pdf'))] },
          { title: 'Inter-process communication: pipes and shared memory', resources: [art('Wikipedia: Inter-process communication', WIKI('Inter-process_communication'))] },
        ],
        quiz: { title: 'Module 1 self-check', questions: [
          q('When a program makes a system call, the CPU…', ['Traps into kernel mode, runs the handler, then returns to user mode', 'Stays in user mode', 'Starts a new process', 'Halts until the next interrupt'], 0),
          q('fork() returns…', ['0 in the child and the child PID in the parent', 'The PID in both', '0 in both', 'Always -1'], 0),
          q('The process control block does NOT store…', ['The source code of the program', 'The program counter', 'The process state', 'Open file information'], 0),
          q('A process in the "ready" state is…', ['Waiting to be scheduled on a CPU', 'Waiting for I/O', 'Currently executing', 'Terminated'], 0),
        ] },
      },
      {
        code: 'M2', title: 'Threads and CPU Scheduling',
        substages: [
          { title: 'Threads versus processes; user and kernel threads', resources: [pdf('OSTEP Ch 26: Concurrency and Threads', OSTEP('threads-intro.pdf'))] },
          { title: 'The pthreads API', resources: [pdf('OSTEP Ch 27: Thread API', OSTEP('threads-api.pdf'))] },
          { title: 'Scheduling criteria: turnaround, response, throughput', resources: [pdf('OSTEP Ch 7: Scheduling', OSTEP('cpu-sched.pdf'))] },
          { title: 'FCFS, SJF, priority and round robin', resources: [art('Wikipedia: Scheduling (computing)', WIKI('Scheduling_(computing)'))] },
          { title: 'Multilevel feedback queues', resources: [pdf('OSTEP Ch 8: MLFQ', OSTEP('cpu-sched-mlfq.pdf'))] },
          { title: 'Multiprocessor scheduling', resources: [pdf('OSTEP Ch 10: Multi-CPU Scheduling', OSTEP('cpu-sched-multi.pdf'))], optional: true },
        ],
        quiz: { title: 'Module 2 self-check', questions: [
          q('Threads of one process share…', ['The address space', 'Their stacks', 'Their registers', 'Their program counters'], 0),
          q('Round robin mainly improves…', ['Response time', 'Turnaround time', 'Throughput', 'Disk usage'], 0),
          q('SJF is optimal for average turnaround when…', ['All jobs arrive together and lengths are known', 'Jobs are interactive', 'Jobs arrive randomly', 'Time slices are tiny'], 0),
          q('In an MLFQ, a job that uses its whole allotment is…', ['Moved to a lower-priority queue', 'Moved to a higher-priority queue', 'Terminated', 'Left where it is'], 0),
        ] },
      },
      {
        code: 'M3', title: 'Process Synchronisation and Deadlocks',
        substages: [
          { title: 'Race conditions and the critical-section problem', resources: [pdf('OSTEP Ch 28: Locks', OSTEP('threads-locks.pdf'))] },
          { title: "Peterson's solution and hardware support", resources: [art("Wikipedia: Peterson's algorithm", WIKI("Peterson%27s_algorithm"))] },
          { title: 'Mutex locks and semaphores', resources: [pdf('OSTEP Ch 31: Semaphores', OSTEP('threads-sema.pdf'))] },
          { title: 'Condition variables; producer–consumer', resources: [pdf('OSTEP Ch 30: Condition Variables', OSTEP('threads-cv.pdf'))] },
          { title: 'Classic problems: readers–writers, dining philosophers', resources: [art('Wikipedia: Dining philosophers problem', WIKI('Dining_philosophers_problem'))] },
          { title: 'Deadlock: conditions, prevention, avoidance and detection', resources: [art("Wikipedia: Deadlock", WIKI('Deadlock_(computer_science)'))] },
          { title: "Banker's algorithm", resources: [art("Wikipedia: Banker's algorithm", WIKI("Banker%27s_algorithm"))] },
        ],
        quiz: { title: 'Module 3 self-check', questions: [
          q('A race condition means…', ['The result depends on how threads interleave', 'Threads finish in order', 'A lock is never released', 'A CPU overheats'], 0),
          q('wait() on a condition variable must be called…', ['While holding the lock, inside a while loop', 'Without a lock', 'Only once', 'After signal()'], 0),
          q('Deadlock requires all of…', ['Mutual exclusion, hold and wait, no preemption, circular wait', 'Only circular wait', 'Only mutual exclusion', 'Semaphores and monitors'], 0),
          q("The Banker's algorithm is used for deadlock…", ['Avoidance', 'Detection only', 'Recovery', 'Ignorance'], 0),
        ] },
      },
      {
        code: 'M4', title: 'Memory Management and Virtual Memory',
        substages: [
          { title: 'Address spaces, logical versus physical addresses', resources: [pdf('OSTEP Ch 13: Address Spaces', OSTEP('vm-intro.pdf'))] },
          { title: 'Contiguous allocation and fragmentation', resources: [pdf('OSTEP Ch 17: Free-Space Management', OSTEP('vm-freespace.pdf'))] },
          { title: 'Paging and page tables', resources: [pdf('OSTEP Ch 18: Paging', OSTEP('vm-paging.pdf'))] },
          { title: 'TLBs and multi-level page tables', resources: [pdf('OSTEP Ch 19: TLBs', OSTEP('vm-tlbs.pdf')), pdf('OSTEP Ch 20: Smaller Tables', OSTEP('vm-smalltables.pdf'))] },
          { title: 'Segmentation', resources: [pdf('OSTEP Ch 16: Segmentation', OSTEP('vm-segmentation.pdf'))] },
          { title: 'Demand paging and page replacement: FIFO, LRU, optimal', resources: [pdf('OSTEP Ch 22: Swapping Policies', OSTEP('vm-beyondphys-policy.pdf'))] },
          { title: 'Thrashing and the working set', resources: [art('Wikipedia: Thrashing', WIKI('Thrashing_(computer_science)'))] },
        ],
        quiz: { title: 'Module 4 self-check', questions: [
          q('A TLB is…', ['A cache of address translations', 'The main memory', 'A disk cache', 'A page table on disk'], 0),
          q('Internal fragmentation under paging happens because…', ['A process rarely fills its last page', 'Pages are non-contiguous', 'The TLB misses', 'Swap is full'], 0),
          q('A page fault occurs when…', ['The page is not in physical memory', 'The TLB hits', 'The segment ends', 'The process forks'], 0),
          q("Belady's anomaly can occur with…", ['FIFO replacement', 'LRU replacement', 'Optimal replacement', 'All of them'], 0),
        ] },
      },
      {
        code: 'M5', title: 'File Systems and Storage',
        substages: [
          { title: 'Files, directories and the file API', resources: [pdf('OSTEP Ch 39: Files and Directories', OSTEP('file-intro.pdf'))] },
          { title: 'File-system implementation: inodes and allocation', resources: [pdf('OSTEP Ch 40: File System Implementation', OSTEP('file-implementation.pdf'))] },
          { title: 'Disk structure and disk scheduling', resources: [pdf('OSTEP Ch 37: Hard Disk Drives', OSTEP('file-disks.pdf'))] },
          { title: 'RAID', resources: [pdf('OSTEP Ch 38: RAID', OSTEP('file-raid.pdf'))] },
          { title: 'Crash consistency and journaling', resources: [pdf('OSTEP Ch 42: Crash Consistency', OSTEP('file-journaling.pdf'))] },
          { title: 'Protection and security basics', resources: [art('Wikipedia: File-system permissions', WIKI('File-system_permissions'))] },
        ],
        quiz: { title: 'Module 5 self-check', questions: [
          q('An inode stores…', ['Metadata and block pointers for one file', 'The file name', 'The directory listing', 'The boot loader'], 0),
          q('Journaling mainly protects against…', ['Inconsistency after a crash mid-update', 'Disk head wear', 'Viruses', 'Fragmentation'], 0),
          q('RAID 1 provides…', ['Mirroring', 'Striping without redundancy', 'Parity across disks', 'Compression'], 0),
        ] },
      },
    ],
  },

  {
    title: 'Database Management Systems',
    subject: 'BCS403',
    targetYear: 3,
    owner: 0,
    status: 'published',
    description: 'From ER diagrams to transactions: relational modelling, SQL, normalisation and concurrency control.',
    stages: [
      {
        code: 'M1', title: 'Introduction and Entity–Relationship Modelling',
        substages: [
          { title: 'Databases versus file systems; DBMS architecture', resources: [art('Wikipedia: Database', WIKI('Database'))] },
          { title: 'Data models and schemas; three-schema architecture', resources: [art('Wikipedia: Three-schema approach', WIKI('Three-schema_approach'))] },
          { title: 'Entities, attributes, keys and relationships', resources: [art('Wikipedia: Entity–relationship model', WIKI('Entity%E2%80%93relationship_model'))] },
          { title: 'Cardinality, participation and weak entities' },
          { title: 'Exercise: draw an ER diagram for a college library', description: 'Books, members, loans, fines. Mark keys, cardinalities and one weak entity.' },
        ],
        quiz: { title: 'Module 1 self-check', questions: [
          q('A weak entity…', ['Cannot be identified without its owner entity', 'Has no attributes', 'Has more than one primary key', 'Is a relationship'], 0),
          q('The three-schema architecture separates…', ['External, conceptual and internal levels', 'Tables, rows and columns', 'Client, server and network', 'SQL, NoSQL and files'], 0),
          q('Cardinality 1:N between Department and Employee means…', ['One department has many employees, each employee in one department', 'Each employee has many departments', 'Both sides are many', 'There is no relationship'], 0),
        ] },
      },
      {
        code: 'M2', title: 'Relational Model and Relational Algebra',
        substages: [
          { title: 'Relations, tuples, domains and constraints', resources: [art('Wikipedia: Relational model', WIKI('Relational_model'))] },
          { title: 'Keys: super, candidate, primary, foreign' },
          { title: 'Mapping ER diagrams to tables' },
          { title: 'Relational algebra: select, project, join, set operations', resources: [art('Wikipedia: Relational algebra', WIKI('Relational_algebra'))] },
          { title: 'Exercise: express five queries in relational algebra' },
        ],
        quiz: { title: 'Module 2 self-check', questions: [
          q('A foreign key…', ['References a candidate key in another (or the same) relation', 'Must be unique', 'Cannot be null', 'Is the same as a primary key'], 0),
          q('The projection operator π…', ['Chooses columns', 'Chooses rows', 'Joins two tables', 'Sorts a table'], 0),
          q('A natural join…', ['Joins on all common attribute names', 'Joins on nothing', 'Returns a Cartesian product', 'Only works with one table'], 0),
        ] },
      },
      {
        code: 'M3', title: 'SQL',
        substages: [
          { title: 'DDL: CREATE, ALTER, DROP and constraints', resources: [doc('W3Schools: SQL tutorial', 'https://www.w3schools.com/sql/')] },
          { title: 'DML: INSERT, UPDATE, DELETE' },
          { title: 'SELECT, WHERE, ORDER BY, LIMIT', resources: [doc('PostgreSQL tutorial: The SQL language', 'https://www.postgresql.org/docs/current/tutorial-sql.html')] },
          { title: 'Joins: inner, left, right, full', resources: [art('Wikipedia: Join (SQL)', WIKI('Join_(SQL)'))] },
          { title: 'GROUP BY, HAVING and aggregate functions' },
          { title: 'Subqueries, EXISTS and set operations' },
          { title: 'Views, triggers and stored procedures' },
          { title: 'Exercise: 20 queries on a sample schema', resources: [doc('SQLBolt: interactive lessons', 'https://sqlbolt.com/')] },
        ],
        quiz: { title: 'Module 3 self-check', questions: [
          q('HAVING differs from WHERE because it…', ['Filters groups after aggregation', 'Filters rows before aggregation', 'Sorts results', 'Joins tables'], 0),
          q('A LEFT JOIN returns…', ['All rows from the left table plus matches from the right', 'Only matching rows', 'All rows from the right table', 'A Cartesian product'], 0),
          q('Which statement is DDL?', ['CREATE TABLE', 'INSERT', 'UPDATE', 'SELECT'], 0),
          q('A view is…', ['A stored query presented as a virtual table', 'A copy of a table', 'An index', 'A trigger'], 0),
        ] },
      },
      {
        code: 'M4', title: 'Normalisation and Database Design',
        substages: [
          { title: 'Functional dependencies and Armstrong\'s axioms', resources: [art('Wikipedia: Functional dependency', WIKI('Functional_dependency'))] },
          { title: 'Anomalies: insertion, update, deletion' },
          { title: '1NF, 2NF, 3NF', resources: [art('Wikipedia: Database normalization', WIKI('Database_normalization'))] },
          { title: 'BCNF and multivalued dependencies (4NF)' },
          { title: 'Lossless decomposition and dependency preservation' },
          { title: 'Exercise: normalise a flat spreadsheet to 3NF' },
        ],
        quiz: { title: 'Module 4 self-check', questions: [
          q('A relation is in 2NF if it is in 1NF and…', ['No non-key attribute depends on part of a candidate key', 'It has no nulls', 'Every attribute is a key', 'It has exactly two columns'], 0),
          q('3NF removes…', ['Transitive dependencies on the key', 'Partial dependencies only', 'Multivalued dependencies', 'All redundancy'], 0),
          q('BCNF requires that for every FD X → Y…', ['X is a superkey', 'Y is a key', 'X is a single attribute', 'Y is null'], 0),
        ] },
      },
      {
        code: 'M5', title: 'Transactions, Concurrency and Recovery',
        substages: [
          { title: 'ACID properties and transaction states', resources: [art('Wikipedia: ACID', WIKI('ACID'))] },
          { title: 'Schedules, serialisability and conflict equivalence', resources: [art('Wikipedia: Serializability', WIKI('Serializability'))] },
          { title: 'Two-phase locking and deadlocks', resources: [art('Wikipedia: Two-phase locking', WIKI('Two-phase_locking'))] },
          { title: 'Timestamp ordering and optimistic concurrency' },
          { title: 'Recovery: logs, checkpoints, ARIES overview', resources: [art('Wikipedia: Algorithms for Recovery and Isolation Exploiting Semantics', WIKI('Algorithms_for_Recovery_and_Isolation_Exploiting_Semantics'))] },
          { title: 'Indexing: B+ trees and hashing', resources: [art('Wikipedia: B+ tree', WIKI('B%2B_tree'))] },
        ],
        quiz: { title: 'Module 5 self-check', questions: [
          q('Durability means…', ['Committed changes survive crashes', 'Transactions run one at a time', 'Constraints always hold', 'All or nothing'], 0),
          q('Two-phase locking guarantees…', ['Conflict serialisability', 'Freedom from deadlock', 'Recoverability', 'Fast reads'], 0),
          q('A B+ tree keeps data…', ['Only in leaf nodes, linked for range scans', 'In every node', 'In the root', 'Unordered'], 0),
        ] },
      },
    ],
  },

  {
    title: 'Computer Networks',
    subject: 'BCS502',
    targetYear: 3,
    owner: 1,
    status: 'published',
    description: 'The layered model from the physical wire to HTTP. Each module ends with a short quiz.',
    stages: [
      {
        code: 'M1', title: 'Introduction and the Physical Layer',
        substages: [
          { title: 'What the Internet is; packet versus circuit switching', resources: [doc('MDN: How does the Internet work?', MDN('Learn/Common_questions/Web_mechanics/How_does_the_Internet_work'))] },
          { title: 'OSI and TCP/IP layered models', resources: [art('Cloudflare: The OSI model', 'https://www.cloudflare.com/learning/ddos/glossary/open-systems-interconnection-model-osi/')] },
          { title: 'Delay, loss and throughput' },
          { title: 'Transmission media and signals', resources: [art('Wikipedia: Transmission medium', WIKI('Transmission_medium'))] },
          { title: 'Multiplexing and switching' },
        ],
        quiz: { title: 'Module 1 self-check', questions: [
          q('Packet switching differs from circuit switching in that…', ['Resources are shared on demand rather than reserved', 'It needs a dedicated path', 'It is only for voice', 'It cannot lose packets'], 0),
          q('Which is a transport-layer protocol?', ['TCP', 'IP', 'Ethernet', 'HTTP'], 0),
          q('Propagation delay depends on…', ['Distance and signal speed', 'Packet size', 'Router queue length', 'Bandwidth'], 0),
        ] },
      },
      {
        code: 'M2', title: 'Data Link Layer',
        substages: [
          { title: 'Framing and error detection: parity, checksum, CRC', resources: [art('Wikipedia: Cyclic redundancy check', WIKI('Cyclic_redundancy_check'))] },
          { title: 'Flow control: stop-and-wait and sliding window', resources: [art('Wikipedia: Sliding window protocol', WIKI('Sliding_window_protocol'))] },
          { title: 'Multiple access: ALOHA, CSMA/CD, CSMA/CA' },
          { title: 'Ethernet and MAC addressing', resources: [art('Wikipedia: Ethernet', WIKI('Ethernet'))] },
          { title: 'ARP, switches and VLANs', resources: [art('Wikipedia: Address Resolution Protocol', WIKI('Address_Resolution_Protocol'))] },
        ],
        quiz: { title: 'Module 2 self-check', questions: [
          q('CRC is used for…', ['Error detection', 'Error correction', 'Flow control', 'Routing'], 0),
          q('ARP maps…', ['IP addresses to MAC addresses', 'Domain names to IPs', 'Ports to processes', 'MACs to domain names'], 0),
          q('CSMA/CD is used in…', ['Wired Ethernet', 'Wi-Fi', 'Bluetooth', 'Satellite links'], 0),
        ] },
      },
      {
        code: 'M3', title: 'Network Layer',
        substages: [
          { title: 'IPv4 addressing, subnetting and CIDR', resources: [art('Cloudflare: What is the Internet Protocol?', 'https://www.cloudflare.com/learning/network-layer/internet-protocol/')] },
          { title: 'IPv6 basics', resources: [art('Wikipedia: IPv6', WIKI('IPv6'))] },
          { title: 'Routing algorithms: distance vector and link state', resources: [art('Wikipedia: Routing', WIKI('Routing'))] },
          { title: 'RIP, OSPF and BGP' },
          { title: 'NAT, DHCP and ICMP', resources: [art('Wikipedia: Network address translation', WIKI('Network_address_translation'))] },
          { title: 'Exercise: subnet a /24 into four networks' },
        ],
        quiz: { title: 'Module 3 self-check', questions: [
          q('How many usable hosts are in a /26 subnet?', ['62', '64', '126', '30'], 0),
          q('Link-state routing (OSPF) works by…', ['Every router learning the whole topology and running Dijkstra', 'Exchanging distance vectors with neighbours', 'Flooding data packets', 'Static tables'], 0),
          q('NAT allows…', ['Many private hosts to share one public address', 'Faster routing', 'Encryption', 'Larger packets'], 0),
        ] },
      },
      {
        code: 'M4', title: 'Transport Layer',
        substages: [
          { title: 'Multiplexing, ports and sockets', resources: [art("Beej's Guide to Network Programming", 'https://beej.us/guide/bgnet/')] },
          { title: 'UDP', resources: [art('Cloudflare: What is UDP?', 'https://www.cloudflare.com/learning/ddos/glossary/user-datagram-protocol-udp/')] },
          { title: 'Reliable data transfer principles' },
          { title: 'TCP: handshake, sequence numbers, retransmission', resources: [doc('RFC 9293: TCP', 'https://www.rfc-editor.org/rfc/rfc9293')] },
          { title: 'Flow control and congestion control', resources: [art('Wikipedia: TCP congestion control', WIKI('TCP_congestion_control'))] },
        ],
        quiz: { title: 'Module 4 self-check', questions: [
          q('The TCP handshake is…', ['SYN, SYN-ACK, ACK', 'ACK, SYN, FIN', 'SYN, ACK, SYN', 'HELLO, OK, GO'], 0),
          q('UDP provides…', ['Unreliable, connectionless delivery', 'In-order delivery', 'Congestion control', 'Retransmission'], 0),
          q('Slow start…', ['Doubles the congestion window each RTT until a threshold', 'Halves the window every RTT', 'Fixes the window at 1', 'Is a DNS feature'], 0),
        ] },
      },
      {
        code: 'M5', title: 'Application Layer and Security',
        substages: [
          { title: 'HTTP: messages, methods, status codes', resources: [doc('MDN: An overview of HTTP', MDN('Web/HTTP/Overview'))] },
          { title: 'DNS', resources: [art('Cloudflare: What is DNS?', 'https://www.cloudflare.com/learning/dns/what-is-dns/')] },
          { title: 'Email: SMTP, POP3, IMAP', resources: [art('Wikipedia: Simple Mail Transfer Protocol', WIKI('Simple_Mail_Transfer_Protocol'))] },
          { title: 'TLS and HTTPS', resources: [art('Cloudflare: What is TLS?', 'https://www.cloudflare.com/learning/ssl/transport-layer-security-tls/')] },
          { title: 'Exercise: capture an HTTP session in Wireshark', resources: [doc("Wireshark User's Guide", 'https://www.wireshark.org/docs/wsug_html_chunked/')] },
        ],
        quiz: { title: 'Module 5 self-check', questions: [
          q('DNS resolves…', ['Domain names to IP addresses', 'IPs to MACs', 'Ports to services', 'URLs to files'], 0),
          q('HTTP status 404 means…', ['Not found', 'Unauthorised', 'Server error', 'OK'], 0),
          q('TLS provides…', ['Confidentiality, integrity and authentication', 'Only compression', 'Routing', 'Address translation'], 0),
        ] },
      },
    ],
  },

  {
    title: 'Data Structures & Algorithms Practice',
    subject: 'BCS304',
    targetYear: 0,
    owner: 1,
    status: 'published',
    description: 'Five modules of hand-picked LeetCode problems, easy to hard. Tick a problem once you have solved it yourself.',
    stages: [
      {
        code: 'M1', title: 'Arrays, Strings and Hashing',
        substages: [
          lc('two-sum', 'easy'), lc('contains-duplicate', 'easy'), lc('valid-anagram', 'easy'), lc('best-time-to-buy-and-sell-stock', 'easy'),
          lc('maximum-subarray', 'medium'), lc('product-of-array-except-self', 'medium'), lc('group-anagrams', 'medium'), lc('longest-consecutive-sequence', 'medium'),
          lc('valid-palindrome', 'easy'), lc('longest-substring-without-repeating-characters', 'medium'), lc('3sum', 'medium'), lc('trapping-rain-water', 'hard', true),
        ],
        quiz: { title: 'Module 1 self-check', questions: [
          q("Kadane's algorithm runs in…", ['O(n)', 'O(n log n)', 'O(n²)', 'O(1)'], 0),
          q('Two Sum with a hash map costs…', ['O(n) time, O(n) space', 'O(n²) time', 'O(log n) time', 'O(1) space'], 0),
          q('In Longest Substring Without Repeating Characters the window shrinks when…', ['The new character is already inside the window', 'The window is empty', 'Every k steps', 'Never'], 0),
        ] },
      },
      {
        code: 'M2', title: 'Stacks, Queues and Linked Lists',
        substages: [
          lc('valid-parentheses', 'easy'), lc('min-stack', 'medium'), lc('daily-temperatures', 'medium'), lc('evaluate-reverse-polish-notation', 'medium'),
          lc('implement-queue-using-stacks', 'easy'), lc('reverse-linked-list', 'easy'), lc('merge-two-sorted-lists', 'easy'), lc('linked-list-cycle', 'easy'),
          lc('remove-nth-node-from-end-of-list', 'medium'), lc('reorder-list', 'medium'), lc('lru-cache', 'medium'), lc('merge-k-sorted-lists', 'hard', true),
        ],
        quiz: { title: 'Module 2 self-check', questions: [
          q('Valid Parentheses is solved by…', ['Pushing opens and popping on each close', 'Counting characters', 'Sorting', 'Recursion on halves'], 0),
          q("Floyd's cycle detection uses…", ['Slow and fast pointers, O(1) space', 'A visited set', 'Recursion', 'Sorting'], 0),
          q('A monotonic stack finds next greater elements in…', ['O(n)', 'O(n²)', 'O(n log n)', 'O(1)'], 0),
        ] },
      },
      {
        code: 'M3', title: 'Trees and Heaps',
        substages: [
          lc('invert-binary-tree', 'easy'), lc('maximum-depth-of-binary-tree', 'easy'), lc('same-tree', 'easy'), lc('binary-tree-level-order-traversal', 'medium'),
          lc('validate-binary-search-tree', 'medium'), lc('lowest-common-ancestor-of-a-binary-search-tree', 'medium'), lc('kth-smallest-element-in-a-bst', 'medium'),
          lc('kth-largest-element-in-an-array', 'medium'), lc('top-k-frequent-elements', 'medium'), lc('implement-trie-prefix-tree', 'medium'),
          lc('binary-tree-maximum-path-sum', 'hard', true), lc('find-median-from-data-stream', 'hard', true),
        ],
        quiz: { title: 'Module 3 self-check', questions: [
          q('In-order traversal of a BST gives…', ['Sorted ascending keys', 'Level order', 'Reverse order', 'Random order'], 0),
          q('Level-order traversal uses a…', ['Queue', 'Stack', 'Heap', 'Hash map'], 0),
          q('Extracting the minimum from a binary heap costs…', ['O(log n)', 'O(1)', 'O(n)', 'O(n log n)'], 0),
        ] },
      },
      {
        code: 'M4', title: 'Graphs',
        substages: [
          lc('number-of-islands', 'medium'), lc('clone-graph', 'medium'), lc('max-area-of-island', 'medium'), lc('pacific-atlantic-water-flow', 'medium'),
          lc('rotting-oranges', 'medium'), lc('course-schedule', 'medium'), lc('number-of-connected-components-in-an-undirected-graph', 'medium'),
          lc('graph-valid-tree', 'medium'), lc('network-delay-time', 'medium'), lc('word-ladder', 'hard', true), lc('alien-dictionary', 'hard', true),
        ],
        quiz: { title: 'Module 4 self-check', questions: [
          q('BFS gives shortest paths in…', ['Unweighted graphs', 'Any weighted graph', 'Only trees', 'Only DAGs'], 0),
          q('Topological sort applies to…', ['Directed acyclic graphs', 'Undirected graphs', 'Graphs with cycles', 'Complete graphs'], 0),
          q("Dijkstra's algorithm fails with…", ['Negative edge weights', 'Large graphs', 'Undirected graphs', 'Dense graphs'], 0),
        ] },
      },
      {
        code: 'M5', title: 'Dynamic Programming and Greedy',
        substages: [
          lc('climbing-stairs', 'easy'), lc('house-robber', 'medium'), lc('coin-change', 'medium'), lc('longest-increasing-subsequence', 'medium'),
          lc('word-break', 'medium'), lc('longest-common-subsequence', 'medium'), lc('unique-paths', 'medium'), lc('edit-distance', 'medium'),
          lc('jump-game', 'medium'), lc('gas-station', 'medium'), lc('merge-intervals', 'medium'), lc('burst-balloons', 'hard', true),
        ],
        quiz: { title: 'Module 5 self-check', questions: [
          q('Climbing Stairs follows…', ['f(n) = f(n-1) + f(n-2)', 'f(n) = 2f(n-1)', 'f(n) = f(n/2)', 'f(n) = n!'], 0),
          q('Memoisation versus tabulation is…', ['Top-down with a cache versus bottom-up table filling', 'Recursion versus loops only', 'The same thing', 'Greedy versus DP'], 0),
          q('House Robber uses…', ['dp[i] = max(dp[i-1], dp[i-2] + nums[i])', 'dp[i] = dp[i-1] + nums[i]', 'dp[i] = min(dp[i-1], nums[i])', 'dp[i] = nums[i]'], 0),
        ] },
      },
    ],
  },

  {
    title: 'Web Technology',
    subject: 'BCS501',
    targetYear: 3,
    owner: 0,
    status: 'draft',
    description: 'HTML, CSS, JavaScript, Node and React. Still being written.',
    stages: [
      { code: 'M1', title: 'HTML5 and CSS3', substages: [
        { title: 'Semantic HTML', resources: [doc('MDN: HTML basics', MDN('Learn/Getting_started_with_the_web/HTML_basics'))] },
        { title: 'CSS selectors and the box model', resources: [doc('MDN: CSS basics', MDN('Learn/Getting_started_with_the_web/CSS_basics'))] },
        { title: 'Flexbox and grid', resources: [doc('MDN: CSS layout', MDN('Learn/CSS/CSS_layout'))] },
        { title: 'Responsive design', resources: [doc('MDN: Responsive design', MDN('Learn/CSS/CSS_layout/Responsive_Design'))] },
      ] },
      { code: 'M2', title: 'JavaScript Fundamentals', substages: [
        { title: 'Values, functions and scope', resources: [doc('MDN: JavaScript first steps', MDN('Learn/JavaScript/First_steps'))] },
        { title: 'Objects, arrays and prototypes' },
        { title: 'Promises and async/await', resources: [doc('MDN: Asynchronous JavaScript', MDN('Learn/JavaScript/Asynchronous'))] },
      ] },
      { code: 'M3', title: 'DOM, Events and Forms', substages: [
        { title: 'Selecting and changing DOM nodes', resources: [doc('MDN: Introduction to the DOM', MDN('Web/API/Document_Object_Model/Introduction'))] },
        { title: 'Event handling', resources: [doc('MDN: Introduction to events', MDN('Learn/JavaScript/Building_blocks/Events'))] },
        { title: 'Form validation and fetch', resources: [doc('MDN: Using the Fetch API', MDN('Web/API/Fetch_API/Using_Fetch'))] },
      ] },
      { code: 'M4', title: 'Node.js and Express', substages: [
        { title: 'Node basics and npm', resources: [doc('Node.js: Introduction', 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs')] },
        { title: 'Express routing and middleware', resources: [doc('Express: Routing', 'https://expressjs.com/en/guide/routing.html')] },
        { title: 'REST APIs and JSON' },
      ] },
      { code: 'M5', title: 'React', substages: [
        { title: 'Components and props', resources: [doc('React: Your first component', 'https://react.dev/learn/your-first-component')] },
        { title: 'State and events', resources: [doc('React: Adding interactivity', 'https://react.dev/learn/adding-interactivity')] },
        { title: 'Fetching data and routing' },
      ] },
    ],
  },
];
