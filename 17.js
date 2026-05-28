function fetchData(url) {
  return new Promise((resolve, reject) => {
    const delay = Math.floor(Math.random() * 2000) + 1000;
    const isError = Math.random() < 0.3;

    setTimeout(() => {
      if (isError) {
        console.log(`Запрос к ${url} завершился ошибкой`);
        reject(new Error(`Ошибка при запросе к ${url}`));
      } else {
        console.log(`Запрос к ${url} выполнен успешно`);
        resolve(`Данные от ${url}`);
      }
    }, delay);
  });
}

// ─── Приоритетная очередь (max-heap по priority, затем по порядку поступления) ───

class PriorityQueue {
  constructor() {
    // Элементы: { request, retryCount, order }
    this._heap = [];
    this._order = 0; // монотонно растущий счётчик для стабильной сортировки
  }

  enqueue(request, retryCount = 0) {
    this._heap.push({ request, retryCount, order: this._order++ });
    this._bubbleUp(this._heap.length - 1);
  }

  dequeue() {
    if (this.isEmpty()) return null;
    const top = this._heap[0];
    const last = this._heap.pop();
    if (this._heap.length > 0) {
      this._heap[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  isEmpty() {
    return this._heap.length === 0;
  }

  get size() {
    return this._heap.length;
  }

  // Сравнение: больший priority — выше; при равенстве — меньший order (раньше пришёл)
  _compare(a, b) {
    if (b.request.priority !== a.request.priority) {
      return b.request.priority - a.request.priority; // max-heap
    }
    return a.order - b.order; // FIFO при равном приоритете
  }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this._compare(this._heap[i], this._heap[parent]) < 0) {
        [this._heap[i], this._heap[parent]] = [this._heap[parent], this._heap[i]];
        i = parent;
      } else break;
    }
  }

  _sinkDown(i) {
    const n = this._heap.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;

      if (left < n && this._compare(this._heap[left], this._heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && this._compare(this._heap[right], this._heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === i) break;

      [this._heap[i], this._heap[smallest]] = [this._heap[smallest], this._heap[i]];
      i = smallest;
    }
  }
}

// ─── RequestProcessor ───────────────────────────────────────────────────────────

class RequestProcessor {
  static MAX_CONCURRENCY = 3;
  static MAX_RETRIES = 2;

  constructor() {
    this._queue = new PriorityQueue();
    this._activeCount = 0;
  }

  /**
   * Принимает запрос и ставит его в очередь
   * @param {{ id: number, url: string, priority: number }} request
   */
  process(request) {
    console.log(`📥 Поступил запрос #${request.id} (приоритет: ${request.priority})`);
    this._enqueueAndRun(request, 0);
  }

  _enqueueAndRun(request, retryCount) {
    this._queue.enqueue(request, retryCount);
    this._runNext();
  }

  _runNext() {
    // Запускаем столько задач, сколько позволяет лимит
    while (this._activeCount < RequestProcessor.MAX_CONCURRENCY && !this._queue.isEmpty()) {
      const { request, retryCount } = this._queue.dequeue();
      this._execute(request, retryCount);
    }
  }

  async _execute(request, retryCount) {
    this._activeCount++;

    const attemptLabel = retryCount === 0
      ? `первая попытка`
      : `повтор ${retryCount}/${RequestProcessor.MAX_RETRIES}`;

    console.log(
      `🚀 Выполняется запрос #${request.id} [${attemptLabel}] | активных: ${this._activeCount} | в очереди: ${this._queue.size}`
    );

    try {
      const result = await fetchData(request.url);
      console.log(`✅ Запрос #${request.id} завершён успешно: "${result}"`);
    } catch (err) {
      if (retryCount < RequestProcessor.MAX_RETRIES) {
        console.warn(`⚠️  Запрос #${request.id} упал (попытка ${retryCount + 1}), ставим в очередь повторно...`);
        // Ретрай кладём обратно в очередь с тем же приоритетом
        this._queue.enqueue(request, retryCount + 1);
      } else {
        console.error(`❌ Запрос #${request.id} окончательно провалился после ${RequestProcessor.MAX_RETRIES} ретраев: ${err.message}`);
      }
    } finally {
      this._activeCount--;
      // После завершения — пробуем запустить следующий из очереди
      this._runNext();
    }
  }
}

// ─── Запуск ─────────────────────────────────────────────────────────────────────

const processor = new RequestProcessor();

const requests = [
  { id: 1,  url: 'https://api.example.com/user/1', priority: 3 },
  { id: 2,  url: 'https://api.example.com/user/2', priority: 1 },
  { id: 3,  url: 'https://api.example.com/user/3', priority: 2 },
  { id: 4,  url: 'https://api.example.com/user/4', priority: 5 },
  { id: 5,  url: 'https://api.example.com/user/5', priority: 3 },
  { id: 6,  url: 'https://api.example.com/user/6', priority: 1 },
  { id: 7,  url: 'https://api.example.com/user/7', priority: 3 },
  { id: 8,  url: 'https://api.example.com/user/8', priority: 4 },
  { id: 9,  url: 'https://api.example.com/user/9', priority: 3 },
  { id: 10, url: 'https://api.example.com/user/10', priority: 1 },
];

requests.forEach((request, index) => {
  const delay = Math.floor(Math.random() * 1500) + 500;
  setTimeout(() => processor.process(request), delay * index);
});