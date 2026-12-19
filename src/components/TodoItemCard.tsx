/**
 * =========================================================================
 * [WEEK 13 - TASK 02] : MEMOIZED TODO ITEM CARD (REACT.MEMO)
 * =========================================================================
 * Memisahkan item baris Todo List dan membungkusnya dengan React.memo agar
 * baris tugas yang statusnya tidak berubah tidak ikut re-render ketika user
 * mengetik di kolom input atau menambah/menghapus tugas lain.
 * =========================================================================
 */

import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export interface TodoCardItem {
  id: number;
  title: string;
  completed: boolean;
  course?: string;
  userId?: number;
}

interface TodoItemCardProps {
  todo: TodoCardItem;
  onToggle: (todo: TodoCardItem) => void;
  onDelete: (todoId: number) => void;
}

function CheckmarkIcon({
  size = 14,
  color = '#10B981',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 6L9 17L4 12"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TrashIcon({
  size = 18,
  color = '#0D9488',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 6H21M19 6V20C19 21 18 22 17 22H7C6 22 5 21 5 20V6M8 6V4C8 3 9 2 10 2H14C15 2 16 3 16 4V6M10 11V17M14 11V17"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TodoItemCardComponent({
  todo,
  onToggle,
  onDelete,
}: TodoItemCardProps) {
  const handleTogglePress = useCallback(() => {
    onToggle(todo);
  }, [onToggle, todo]);

  const handleDeletePress = useCallback(() => {
    onDelete(todo.id);
  }, [onDelete, todo.id]);

  return (
    <View style={[styles.todoCard, todo.completed && styles.todoCardCompleted]}>
      <Pressable style={styles.todoCheckArea} onPress={handleTogglePress}>
        <View style={[styles.checkbox, todo.completed && styles.checkboxChecked]}>
          {todo.completed && <CheckmarkIcon size={14} color="#10B981" />}
        </View>

        <Text
          style={[styles.todoTitle, todo.completed && styles.todoTitleCompleted]}
          numberOfLines={2}
        >
          {todo.title}
        </Text>
      </Pressable>

      <Pressable
        style={styles.deleteBtn}
        onPress={handleDeletePress}
        hitSlop={8}
        accessibilityLabel="Hapus tugas"
      >
        <TrashIcon size={18} color="#0D9488" />
      </Pressable>
    </View>
  );
}

const TodoItemCard = memo(TodoItemCardComponent);
TodoItemCard.displayName = 'TodoItemCard';

export default TodoItemCard;

const styles = StyleSheet.create({
  todoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  todoCardCompleted: {
    backgroundColor: '#F8FAFC',
    opacity: 0.8,
  },
  todoCheckArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1.8,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  todoTitle: {
    flex: 1,
    fontSize: 14,
    color: '#1E293B',
    lineHeight: 20,
  },
  todoTitleCompleted: {
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  deleteBtn: {
    padding: 8,
    borderRadius: 6,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    marginLeft: 8,
  },
});
