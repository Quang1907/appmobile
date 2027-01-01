-- Migration: 002_vocabulary_mindmaps.down.sql (ROLLBACK)
DROP TABLE IF EXISTS mind_map_node_progress;
DROP TABLE IF EXISTS mind_map_relations;
DROP TABLE IF EXISTS mind_map_nodes;
DROP TABLE IF EXISTS mind_maps;
