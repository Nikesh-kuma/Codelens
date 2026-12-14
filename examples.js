const lessons = [
  [
    "Pointers · swap",
    "",
    "Watch the addresses of x and y as swap changes the original variables.",
    `void swap(int *a, int *b) {
    int temp = *a;
    *a = *b;
    *b = temp;
}

int main(void) {
    int x = 7, y = 42;
    swap(&x, &y);
    printf("%d %d\\n", x, y);
    return 0;
}`,
  ],
  [
    "Recursion · factorial",
    "5",
    "Follow the return values back up the call tree.",
    `int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

int main(void) {
    int n;
    scanf("%d", &n);
    int answer = factorial(n);
    printf("%d\\n", answer);
    return 0;
}`,
  ],
  [
    "Arrays · even and odd",
    "6 2 9 0 7 4 6",
    "The first number gives the array length. Try changing it and supplying new elements.",
    `int countEven(int a[], int n);

int main(void) {
    int n;
    scanf("%d", &n);
    int nums[n];
    for (int i=0; i<n; i++)
        scanf("%d", &nums[i]);
    int even = countEven(nums, n);
    printf("Even: %d\\nOdd: %d", even, n-even);
    return 0;
}

int countEven(int a[], int n) {
    int count = 0;
    for (int i=0; i<n; i++) {
        if (a[i] % 2 == 0) count++;
    }
    return count;
}`,
  ],
  [
    "Switch · calculator",
    "2 13 8",
    "Choose 1 for addition, 2 for subtraction or 3 for multiplication. Then supply two integers.",
    `int main(void) {
    int op, a, b;
    scanf("%d %d %d", &op, &a, &b);
    switch (op) {
        case 1: printf("%d", a+b); break;
        case 2: printf("%d", a-b); break;
        case 3: printf("%d", a*b); break;
        default: printf("Unknown operation");
    }
    return 0;
}`,
  ],
  [
    "Heap · dynamic array",
    "4",
    "Watch the heap grow and disappear. Remove free(p) to see a leak warning.",
    `int main(void) {
    int n;
    scanf("%d", &n);
    int *p = calloc(n, sizeof(int));
    int sum = 0;
    for (int i=0; i<n; i++) {
        p[i] = (i+1) * (i+1);
        sum += p[i];
    }
    printf("Sum = %d", sum);
    free(p);
    return 0;
}`,
  ],
  [
    "Sorting · bubble sort",
    "",
    "Track adjacent swaps. Set a breakpoint on the assignment inside the if block.",
    `int main(void) {
    int a[] = {5,3,1,4,2};
    for(int i=0;i<4;i++){
        for(int j=0;j<4-i;j++){
            if(a[j]>a[j+1]){
                int temp=a[j];
                a[j]=a[j+1];
                a[j+1]=temp;
            }
        }
    }
    for(int k=0;k<5;k++)
        printf("%d ",a[k]);
    return 0;
}`,
  ],
  [
    "Recursion · Fibonacci",
    "5",
    "Open Calls and compare the two branches. Each call gets a fresh stack frame.",
    `int fib(int n) {
    if (n < 2) return n;
    int left = fib(n-1);
    int right = fib(n-2);
    return left + right;
}

int main(void) {
    int n;
    scanf("%d", &n);
    printf("%d", fib(n));
    return 0;
}`,
  ],
  [
    "Loops · digit sum",
    "789",
    "Integer division removes the final digit. The remainder tells you which digit it was.",
    `int main(void) {
    int n, sum = 0;
    scanf("%d", &n);
    do {
        sum += n % 10;
        n /= 10;
    } while (n > 0);
    printf("%d", sum);
    return 0;
}`,
  ],
  [
    "Search · binary search",
    "11",
    "Change the target. A result of -1 means it was absent.",
    `int main(void) {
    int a[] = {1,3,5,7,11,13,17};
    int target;
    scanf("%d", &target);
    int lo=0, hi=6, found=-1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) {
            found = mid;
            break;
        }
        if (a[mid] < target) lo=mid+1;
        else hi=mid-1;
    }
    printf("%d", found);
    return 0;
}`,
  ],
  [
    "Practice · blank program",
    "",
    "Write an integer C program. Press Ctrl + Enter to trace.",
    `int main(void) {
    printf("Hello, Rudr!\\n");
    return 0;
}`,
  ],
];
for (const lesson of lessons)
  lesson[3] =
    "#include <stdio.h>\n" +
    (lesson[0].startsWith("Heap") ? "#include <stdlib.h>\n" : "") +
    "\n" +
    lesson[3];
if (typeof module !== "undefined") module.exports = lessons;
