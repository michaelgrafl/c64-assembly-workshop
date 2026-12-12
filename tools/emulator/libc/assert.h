/* Minimal freestanding libc shim: the core is built with assertions disabled. */
#pragma once
#define assert(c) ((void)0)
